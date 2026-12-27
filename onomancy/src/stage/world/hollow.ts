import type { BufferGeometry, Fog, Material } from 'three'
import { Group, OctahedronGeometry, Mesh, Vector3, Vector4 } from 'three'

import { damp } from '../core/rng.ts'
import { look } from '../look/look.ts'
import { createAir } from './air.ts'
import { buildArmchair } from './armchair.ts'
import { bake } from './bake.ts'
import { buildBarn, buildBathhouse, buildHouse, buildJar } from './buildings.ts'
import type { CrowdParts } from './crowd.ts'
import { buildCrowd, dressCrowd } from './crowd.ts'
import type { Lamp, Site } from './kit.ts'
import {
    createWorldUniforms,
    crowdMaterial,
    flowerMaterial,
    grassMaterial,
    groundMaterial,
    heartMaterial,
    leafMaterial,
    propMaterial,
    waterMaterial,
} from './materials.ts'
import type { Dish } from './meal.ts'
import { createMeal } from './meal.ts'
import type { MoldResult } from './mold.ts'
import { Mold, toGeometry } from './mold.ts'
import { Foliage, flowerGeometry, grassGeometry } from './plants.ts'
import type { SkyOrder } from './sky.ts'
import { createSky } from './sky.ts'
import { buildCat, buildPartner, buildSacks } from './soft.ts'
import type { Place, PlaceId } from './terrain.ts'
import { GroundMask, PLACES, SITE, groundGeometry, heightAt, pondLevel } from './terrain.ts'
import type { Trinkets } from './trinkets.ts'
import { createTrinkets } from './trinkets.ts'
import {
    buildBalance,
    buildBrace,
    buildFence,
    buildGarden,
    buildGate,
    buildHaul,
    buildLanterns,
    buildLeap,
    buildOrchard,
    buildPond,
    buildPonder,
    buildRing,
    buildTrough,
    plantRim,
    waterGeometry,
} from './yard.ts'

export type { SkyOrder, Weather } from './sky.ts'
export { WEATHERS } from './sky.ts'
export type { Place, PlaceId } from './terrain.ts'
export type { TrinketId } from './trinkets.ts'

export const UPGRADES = ['barn', 'pond', 'orchard', 'garden', 'bathhouse', 'lanterns'] as const
export type Upgrade = (typeof UPGRADES)[number]
/** Every upgrade goes from 0 to this. */
export const UPGRADE_MAX = 3

export interface HollowOptions {
    quality?: 'phone' | 'full'
    upgrades?: Partial<Record<Upgrade, number>>
    fair?: boolean
}

export interface Hollow {
    group: Group
    /** Give this to `scene.fog`. The Hollow keeps its color and distance in step with the sky. */
    fog: Fog
    update: (dtS: number, cameraPosition: Vector3) => void
    dispose: () => void
    /** Height of the ground, in meters. Under water it is the height of the bed. */
    heightAt: (x: number, z: number) => number
    /** Where to stand to use a place, and the way to look from there. */
    places: Record<PlaceId, Place>
    /** Things to walk round. One sees over the low ones. The same array for good; its contents change with the upgrades. */
    blocked: { x: number; z: number; radius: number; low?: true }[]
    setSky: (order: SkyOrder) => void
    setUpgrade: (name: Upgrade, level: number) => void
    /** Puts up the bunting, the poles and the awning at the sparring ring, or takes them down. */
    setFair: (on: boolean) => void
    /** The crowd at the fair hops and waves, 0 to 1, and settles again within two seconds. */
    cheer: (amount: number) => void
    /** Supper: a bowl of something in front of whoever stands at `places.bowl`. null takes it away. */
    setMeal: (dish: Dish | null) => void
    /** Whoever stands there eats it. */
    eatMeal: () => void
    /** The middle of the food, to look at or to eat from. */
    mealAt: Vector3
    /** Small things to pick up, to wear, and to eat. Whoever takes one puts it back into `group`. */
    trinkets: Trinkets
    /** Puts the butterfly nearest to a point into `out`. False when none flies within `mostM`. */
    flutterNear: (x: number, z: number, mostM: number, out: Vector3) => boolean
    /** Something walks here: grass parts, butterflies lift, puddles ripple. Call it each frame for whatever moves. */
    playful: (x: number, z: number) => void
    /** Top of the jar, where things climb out, and how brightly it shines, 0 to 1. */
    jarMouth: Vector3
    setJarGlow: (glow: number) => void
}

type SectionId = 'yard' | Upgrade | 'ring' | 'crowd'

interface Section {
    mesh: Mesh<BufferGeometry, Material>
    result: MoldResult
    foliage: Foliage
    lamps: Lamp[]
    blocked: Site['blocked']
    smoke: Site['smoke']
}

function swap(mesh: Mesh<BufferGeometry, Material>, geometry: BufferGeometry): void {
    mesh.geometry.dispose()
    mesh.geometry = geometry
}

export function createHollow(options: HollowOptions = {}): Hollow {
    const detail = options.quality === 'phone' ? 0.5 : 1
    const group = new Group()
    group.name = 'hollow'
    const mask = new GroundMask()
    const world = createWorldUniforms(mask.texture)
    const sky = createSky(world, detail)
    const air = createAir(detail, {
        petal: world.uBlossom.value,
        leaf: world.uLeafLow.value,
        leafOther: world.uLeafOther.value,
        mist: world.uMist.value,
        blown: world.uBlown,
    })
    group.add(sky.group, air.group)

    const levels: Record<Upgrade, number> = {
        barn: 0,
        pond: 0,
        orchard: 0,
        garden: 0,
        bathhouse: 0,
        lanterns: 0,
        ...options.upgrades,
    }
    let fair = options.fair ?? false
    const jarMouth = new Vector3()
    let crowd: CrowdParts | null = null

    const builders: Record<SectionId, (site: Site) => void> = {
        yard(site) {
            buildHouse(site)
            jarMouth.copy(buildJar(site).mouth)
            buildFence(site)
            buildGate(site)
            buildTrough(site)
            buildHaul(site)
            buildLeap(site)
            buildPonder(site)
            buildBalance(site)
            buildBrace(site)
            plantRim(site)
            // Last, so that nothing before it draws other random numbers.
            buildArmchair(site)
            buildSacks(site)
            buildCat(site)
        },
        barn: (site) => buildBarn(site, levels.barn),
        pond: (site) => buildPond(site, levels.pond),
        orchard: (site) => buildOrchard(site, levels.orchard),
        garden: (site) => buildGarden(site, levels.garden),
        bathhouse: (site) => buildBathhouse(site, levels.bathhouse),
        lanterns: (site) => buildLanterns(site, levels.lanterns),
        ring: (site) => {
            buildRing(site, fair)
            // Last, so that nothing before it draws other random numbers.
            buildPartner(site)
        },
        crowd(site) {
            crowd = fair ? buildCrowd(site) : null
        },
    }

    const props = propMaterial(world)
    const uCheer = { value: 0 }
    let spirit = 0
    const folk = crowdMaterial(world, uCheer)
    const meal = createMeal(world, props, air.setSteam)
    const trinkets = createTrinkets(props)
    group.add(meal.group, trinkets.group)
    const sections = new Map<SectionId, Section>()
    const blocked: Site['blocked'] = []
    const build = (id: SectionId): void => {
        const mold = new Mold(id, detail)
        const site: Site = { mold, foliage: new Foliage(detail), lamps: [], blocked: [], smoke: [] }
        builders[id](site)
        const result = mold.finish()
        const old = sections.get(id)
        const geometry = toGeometry(result)
        if (id === 'crowd' && crowd) {
            dressCrowd(geometry, crowd)
        }
        const mesh = old?.mesh ?? new Mesh<BufferGeometry, Material>(geometry, id === 'crowd' ? folk : props)
        if (old) {
            swap(mesh, geometry)
        } else {
            mesh.name = `hollow-${id}`
            mesh.castShadow = true
            mesh.receiveShadow = true
            // Only the parts worth a shadow go into the shadow map.
            mesh.onBeforeShadow = () => {
                mesh.geometry.setDrawRange(0, sections.get(id)?.result.castCount ?? 0)
            }
            mesh.onAfterShadow = () => {
                mesh.geometry.setDrawRange(sections.get(id)?.result.drawFrom ?? 0, Infinity)
            }
            group.add(mesh)
        }
        mesh.geometry.setDrawRange(result.drawFrom, Infinity)
        mesh.visible = result.index.length > 0
        sections.set(id, {
            mesh,
            result,
            foliage: site.foliage,
            lamps: site.lamps,
            blocked: site.blocked,
            smoke: site.smoke,
        })
    }

    const ground = new Mesh(groundGeometry(detail), groundMaterial(world))
    ground.name = 'ground'
    ground.receiveShadow = true
    const grass = new Mesh<BufferGeometry, Material>(undefined, grassMaterial(world))
    grass.name = 'grass'
    grass.receiveShadow = true
    grass.frustumCulled = false
    const flowers = new Mesh<BufferGeometry, Material>(undefined, flowerMaterial(world))
    flowers.name = 'flowers'
    flowers.receiveShadow = true
    flowers.frustumCulled = false
    const leafLook = leafMaterial(world)
    const leaves = new Mesh<BufferGeometry, Material>(undefined, leafLook)
    leaves.name = 'leaves'
    leaves.receiveShadow = true
    leaves.frustumCulled = false
    const heartLook = heartMaterial(world)
    const hearts = new Mesh<BufferGeometry, Material>(undefined, heartLook.material)
    hearts.name = 'leaf-hearts'
    hearts.castShadow = true
    hearts.receiveShadow = true
    hearts.customDepthMaterial = heartLook.depth
    hearts.frustumCulled = false
    const sphere = new OctahedronGeometry(1, detail < 1 ? 1 : 2)
    const water = new Mesh<BufferGeometry, Material>(undefined, waterMaterial(world))
    water.name = 'water'
    water.receiveShadow = true
    group.add(ground, grass, flowers, hearts, leaves, water)

    /** Occlusion, lamplight, plants, and everything else that depends on what stands where. */
    const finish = (isWater: boolean): void => {
        const all = [...sections.values()]
        const lamps = all.flatMap((section) => section.lamps)
        const smoke = all.flatMap((section) => section.smoke)
        const foliage = Foliage.join(all.map((section) => section.foliage))
        bake(
            all.map((section) => section.result),
            foliage,
            lamps,
            mask,
        )
        for (const { mesh } of all) {
            mesh.geometry.getAttribute('aLight').needsUpdate = true
        }
        blocked.length = 0
        blocked.push(...all.flatMap((section) => section.blocked))
        air.setLamps(lamps, smoke)
        swap(leaves, foliage.leafGeometry(4))
        swap(hearts, foliage.heartGeometry(sphere))
        swap(grass, grassGeometry(mask, detail < 1 ? 1250 : 2350, detail < 1 ? 3 : 4))
        swap(flowers, flowerGeometry(mask, detail < 1 ? 160 : 270))
        if (isWater) {
            swap(water, waterGeometry(levels.pond))
        }
    }

    for (const id of ['yard', ...UPGRADES, 'ring', 'crowd'] as const) {
        build(id)
    }
    finish(true)

    // A new building arrives with a hop.
    let arriving: SectionId | null = null
    let arriveS = 0
    const hop = (dtS: number): void => {
        if (!arriving) {
            return
        }
        const mesh = sections.get(arriving)?.mesh
        arriveS += dtS
        const t = Math.min(1, arriveS / 0.8)
        const spring = 1 - Math.exp(-6 * t) * Math.cos(t * 11)
        const high = t >= 1 ? 1 : 0.35 + 0.65 * spring
        const wide = t >= 1 ? 1 : 1 + (1 - high) * 0.22
        const at =
            arriving === 'yard' || arriving === 'lanterns' || arriving === 'crowd' ? { x: 0, z: 0 } : SITE[arriving]
        mesh?.scale.set(wide, high, wide)
        mesh?.position.set(at.x * (1 - wide), 0, at.z * (1 - wide))
        if (t >= 1) {
            arriving = null
        }
    }

    // Feet: where something walks, for the grass, the puddles and the pond.
    const feet = world.uFeet.value
    const fresh = [0, 0, 0, 0]
    const stepped = [new Vector4(), new Vector4(), new Vector4(), new Vector4()]
    let nextRing = 0
    const ripple = (x: number, z: number, strength: number): void => {
        world.uRings.value[nextRing].set(x, z, 0, strength)
        nextRing = (nextRing + 1) % world.uRings.value.length
    }
    const playful = (x: number, z: number): void => {
        let slot = 0
        let best = Infinity
        for (let i = 0; i < 4; i++) {
            const d = feet[i].w > 0.02 ? Math.hypot(feet[i].x - x, feet[i].y - z) : 2 + i * 0.01
            if (d < best) {
                best = d
                slot = i
            }
        }
        const last = stepped[slot]
        if (best > 1.2) {
            last.set(x, z, 0, 0)
        }
        feet[slot].x = x
        feet[slot].y = z
        feet[slot].z = 0.75
        fresh[slot] = 0.2
        if (Math.hypot(last.x - x, last.y - z) > 0.38) {
            last.set(x, z, 0, 0)
            air.startle(x, z)
            const isPuddle = look.uWet.value > 0.35 && mask.pathAt(x, z) > 0.32
            if (isPuddle || heightAt(x, z) < pondLevel(levels.pond)) {
                ripple(x, z, 1)
            }
        }
    }

    let idleS = 2
    let drops = 0
    return {
        group,
        fog: sky.fog,
        heightAt,
        places: PLACES,
        blocked,
        jarMouth,
        setJarGlow: (glow) => {
            world.uJar.value = glow
        },
        setSky: sky.order,
        setUpgrade(name, level) {
            const wanted = Math.max(0, Math.min(UPGRADE_MAX, Math.round(level)))
            if (levels[name] === wanted) {
                return
            }
            levels[name] = wanted
            build(name)
            finish(name === 'pond')
            if (name !== 'orchard' && name !== 'lanterns') {
                arriving = name
                arriveS = 0
            }
        },
        setFair(on) {
            if (fair !== on) {
                fair = on
                build('ring')
                build('crowd')
                finish(false)
                arriving = 'ring'
                arriveS = 0
            }
        },
        cheer(amount) {
            spirit = Math.max(spirit, Math.min(1, amount))
        },
        setMeal: meal.set,
        eatMeal: meal.eat,
        mealAt: meal.at,
        trinkets,
        flutterNear: air.nearest,
        playful,
        update(dtS, cameraPosition) {
            sky.update(dtS, cameraPosition)
            air.update(dtS, cameraPosition, sky.now)
            hop(dtS)
            meal.update(dtS)
            spirit = Math.max(0, spirit - dtS * 0.55)
            uCheer.value = damp(uCheer.value, spirit, 9, dtS)
            for (let i = 0; i < 4; i++) {
                fresh[i] -= dtS
                feet[i].w = damp(feet[i].w, fresh[i] > 0 ? 1 : 0, fresh[i] > 0 ? 9 : 1.6, dtS)
            }
            for (const ring of world.uRings.value) {
                ring.z += dtS
            }
            // Now and then something in the pond comes up to look.
            idleS -= dtS
            if (idleS < 0) {
                drops++
                idleS = 2.5 + ((drops * 0.618) % 1) * 4
                const a = drops * 2.4
                const r = 0.5 + ((drops * 0.37) % 1) * 1.4
                ripple(SITE.pond.x + Math.cos(a) * r, SITE.pond.z + Math.sin(a) * r, 0.8 * (1 - world.uIce.value))
            }
        },
        dispose() {
            sky.dispose()
            air.dispose()
            mask.texture.dispose()
            for (const mesh of [ground, grass, flowers, hearts, leaves, water]) {
                mesh.geometry.dispose()
                mesh.material.dispose()
            }
            for (const { mesh } of sections.values()) {
                mesh.geometry.dispose()
            }
            props.dispose()
            folk.dispose()
            meal.dispose()
            trinkets.dispose()
            heartLook.depth.dispose()
            sphere.dispose()
            group.removeFromParent()
        },
    }
}
