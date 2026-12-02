import { Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'
import { OrbitRig, loadCrowdKit } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { WALL_BASE_M, WALL_HEIGHT_M, buildCrowdScene } from './scene.ts'
import { crowdReachM, layOutCrowd, pickCharacter, rowOf } from './technique.ts'
import { drawPicked, drawWallLabels } from './xray.ts'

/** The most characters the slider offers: the catalogue's hook. The default is lower (D44). */
const CAPACITY = 10_000

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const hero = ctx.mode === 'hero'
    const kit = await loadCrowdKit(ctx.assetsUrl, ctx.signal)
    const { manifest } = kit.asset
    const { clips } = manifest

    // ----- Controls: the break-it switch and two sliders -----
    const baked = panel.toggle({ id: 'baked', label: 'Baked poses', value: true, primary: true, breakIt: true })
    panel.section('Crowd')
    const count = panel.slider({
        id: 'n',
        label: 'Characters',
        min: 250,
        max: CAPACITY,
        step: 250,
        value: hero ? 2000 : 3000,
    })
    const skinnedCount = panel.slider({
        id: 'skinned',
        label: 'Characters, with baked poses off',
        min: 50,
        max: 1000,
        step: 50,
        value: 300,
    })
    ctx.params.register({ kind: 'number', id: 'pick', value: -2, min: -2, max: CAPACITY, step: 1 })

    // ----- World -----
    const layout = layOutCrowd(ctx.seed, CAPACITY, clips, manifest.fps)
    const scene = buildCrowdScene(gfx, kit, layout, clips)
    // Someone in the front rank is picked from the start, so the wall has a column lit before anyone taps.
    const pickParam = ctx.params.number('pick')
    let picked = pickParam === -2 ? 0 : pickParam
    let picks = 0

    // ----- Camera: from in front of the crowd, looking over it at the wall -----
    const narrow = Math.max(1, 1.5 / gfx.aspect)
    const orbit = new OrbitRig()
    const reachM = crowdReachM(count.value)
    orbit.target.set(0, 2.5, -reachM * 0.3)
    orbit.yawRad = 0.22
    orbit.pitchRad = 0.5
    orbit.distanceM = (20 + reachM * 2.9) * narrow ** 0.9
    orbit.minDistanceM = 4
    orbit.maxDistanceM = 260
    orbit.minPitchRad = 0.06
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 42
    cull.near = 0.3
    cull.far = 700
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 160
    gfx.view.fogFarM = 420
    gfx.stage.islandRadiusM.value = 280

    // ----- HUD -----
    const animatedHud = hud.headline('characters animated')
    const uploadsHud = hud.counter('uploads', 'bone matrices uploaded / frame')
    const poseMsHud = hud.counter('poseMs', 'posing in script', 'ms')
    const framesHud = hud.counter('frames', 'frames in the table')
    const tableHud = hud.counter('tableKb', 'table size, kB')
    const trianglesHud = hud.counter('each', 'triangles a character')
    let poseMsSmoothed = 0

    ctx.lesson.setSteps(
        createLesson({
            picks: () => picks,
            lensOn: () => ctx.lens.mode.value !== 'off',
            baked: () => baked.value,
        }),
    )

    const ray = new Vector3()
    /** The character under a point of the canvas: where the ray meets waist height, then whoever is nearest. */
    const characterAt = (xCss: number, yCss: number, shown: number): number => {
        const canvas = gfx.renderer.domElement
        const camera = gfx.cameras.view
        ray.set((xCss / canvas.clientWidth) * 2 - 1, 1 - (yCss / canvas.clientHeight) * 2, 0.5).unproject(camera)
        ray.sub(camera.position)
        if (ray.y >= -1e-6) {
            return -1
        }
        const t = (0.55 - camera.position.y) / ray.y
        return pickCharacter(layout, shown, camera.position.x + ray.x * t, camera.position.z + ray.z * t)
    }

    return {
        update() {
            // Nothing to simulate: every character's pose is a function of the clock.
        },

        frame(dtS) {
            const { intents } = ctx
            const shown = baked.value ? count.value : Math.min(count.value, skinnedCount.value)
            const timeS = ctx.clock.timeS
            const wallZ = -crowdReachM(count.value) - 4
            scene.setWallZ(wallZ)

            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const hit = characterAt(intents.tapX, intents.tapY, shown)
                if (hit >= 0) {
                    picked = hit
                    picks += 1
                    ctx.params.set('pick', hit)
                }
            }
            if (hero) {
                // The front page picks someone new every few seconds.
                picked = (Math.floor(timeS / 3) * 37) % Math.min(shown, 200)
            }
            if (picked >= shown) {
                picked = -1
            }

            // ----- The technique, or its absence -----
            let uploads = 0
            if (baked.value) {
                scene.showBaked(shown)
                poseMsSmoothed *= 0.9
            } else {
                scene.showSkinned(shown)
                // performance.now() only feeds the HUD. Nothing is scheduled from it.
                const startMs = performance.now()
                uploads = scene.poseSkinned(timeS)
                poseMsSmoothed = poseMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1
            }
            scene.instances.selected.value = picked

            orbit.autoRotateRadPerS = hero ? 0.05 : 0
            orbit.update(intents, dtS)
            orbit.apply(cull)
            gfx.cameras.update()

            animatedHud.set(shown, count.value)
            uploadsHud.set(uploads)
            poseMsHud.set(poseMsSmoothed)
            framesHud.set(manifest.frames)
            tableHud.set(Math.round((kit.asset.poses.byteLength / 1024) * 10) / 10)
            trianglesHud.set(manifest.triangles)

            // ----- X-ray -----
            drawWallLabels(gfx, clips, manifest.frames, wallZ)
            const clip = picked < 0 ? undefined : clips[layout.clip[picked] ?? 0]
            if (clip === undefined) {
                scene.markWall(null, -1)
            } else {
                const row = rowOf(layout, clips, picked, timeS)
                scene.markWall(clip, row)
                drawPicked(gfx, layout, picked, clip, row, manifest.frames, wallZ)
            }
            if (!baked.value) {
                gfx.debug.label(
                    `${shown} skeletons posed in script, ${shown} draw calls`,
                    0,
                    WALL_BASE_M + WALL_HEIGHT_M + 2,
                    wallZ,
                    PALETTE.rejectedFrustum.hex,
                )
            }
        },

        dispose() {
            scene.dispose()
            kit.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('22-crowd'),
    shots: {
        // The hook: three thousand skeletons in one draw, one of them picked out.
        hook: { query: '', frames: 12 },
        // The reveal: close on the front rank with the Lens over everything, bones in colour on body and wall.
        lens: { query: 'lens=full&cam=0_1.5_-4_0.3_0.3_13', frames: 12 },
        // The catalogue's number: ten thousand.
        many: { query: 'n=10000', frames: 12 },
        // Break it: three hundred ordinary skinned meshes.
        broken: { query: 'baked=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=full', label: 'Lens: bones' }],
        seconds: 6,
    },
    mount,
})
