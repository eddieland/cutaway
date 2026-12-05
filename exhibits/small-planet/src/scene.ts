import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Vector3 } from 'three'

import { TOWN_KINDS } from '@cutaway/core'
import type { AreaSpread } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import { createPlanetMaterial, createUnfold } from './scene.tsl.ts'
import type { Unfold } from './scene.tsl.ts'
import {
    BUILDING_KINDS,
    CELLS,
    MAP_COLUMNS,
    MAP_ROWS,
    RADIUS_M,
    buildFace,
    buildFlatMap,
    buildingFrame,
    createPlanetMesh,
    placeTowns,
} from './technique.ts'
import type { Building, PlanetMesh } from './technique.ts'

/** A kit building is a few meters across; on a planet of 20 m radius it is a toy. */
const BUILDING_SCALE = 0.9
/** What a building is drawn as under the Lens, where the ground is colored by area: blueprint ink, linear. */
const BUILDING_LENS = [0.27, 0.65, 1] as const

/** Each face's hinge onto the cross: the line it turns about (a point on it and its axis) and which way. */
const HINGES = [
    { pivot: [1, 0, 1], axis: 'y', turns: -1 },
    { pivot: [-1, 0, 1], axis: 'y', turns: 1 },
    { pivot: [0, 1, 1], axis: 'x', turns: 1 },
    { pivot: [0, -1, 1], axis: 'x', turns: -1 },
    // The face towards the viewer is the middle of the cross and stays where it is.
    { pivot: [0, 0, 1], axis: 'x', turns: 0 },
    // The far face hangs off the bottom face, and so turns twice.
    { pivot: [0, -1, -1], axis: 'x', turns: -1 },
] as const

export interface PlanetScene {
    readonly unfold: Unfold
    /** Build the planet again: six cube faces with their towns, or the flat map. Returns the cells' areas. */
    rebuild: (seed: number, cube: boolean, even: boolean) => { spread: AreaSpread; buildings: number }
    /**
     * `fold` runs 0 (the planet), 1 (a cube), 2 (a cross of six squares; for the flat map, the sheet).
     * `turnRad` is how far the whole thing is turned about its axis.
     */
    setFold: (fold: number, turnRad: number) => void
    dispose: () => void
}

function ease(t: number): number {
    const c = Math.min(1, Math.max(0, t))
    return c * c * (3 - 2 * c)
}

function toGeometry(mesh: PlanetMesh): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(mesh.position, 3))
    geometry.setAttribute('normal', new BufferAttribute(mesh.normal, 3))
    geometry.setAttribute('flatPosition', new BufferAttribute(mesh.flatPosition, 3))
    geometry.setAttribute('flatNormal', new BufferAttribute(mesh.flatNormal, 3))
    geometry.setAttribute('uv', new BufferAttribute(mesh.uv, 2))
    geometry.setAttribute('lensColor', new BufferAttribute(mesh.lensColor, 3))
    geometry.setAttribute('grid', new BufferAttribute(mesh.grid, 2))
    geometry.setDrawRange(0, mesh.vertices)
    return geometry
}

export function buildPlanet(gfx: ExhibitGfx): PlanetScene {
    const unfold = createUnfold()
    const material = createPlanetMaterial(gfx.stage, gfx.artKit.texture, unfold)
    const models = TOWN_KINDS.slice(0, BUILDING_KINDS).map((name) => gfx.artKit.model(name).geometry)

    const root = new Group()
    root.name = 'small-planet-globe'
    const net = new Group()
    net.name = 'small-planet-net'
    root.add(net)
    gfx.scene.add(root)

    const hinges: Group[] = []
    const faces: Mesh[] = []
    for (let face = 0; face < 6; face++) {
        const hinge = new Group()
        hinge.name = `small-planet-hinge-${face}`
        hinge.matrixAutoUpdate = false
        hinges.push(hinge)
        const mesh = new Mesh(new BufferGeometry(), material)
        mesh.name = `small-planet-face-${face}`
        // Culling is not this exhibit's lesson, and three's own is off.
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        hinge.add(mesh)
        faces.push(mesh)
    }
    hinges.forEach((hinge, face) => {
        // The far face hangs off the bottom face's hinge; the rest hang off the planet.
        const parent = face === 5 ? hinges[3] : net
        parent?.add(hinge)
    })

    const map = new Mesh(new BufferGeometry(), material)
    map.name = 'small-planet-flat-map'
    map.frustumCulled = false
    map.matrixAutoUpdate = false
    root.add(map)

    let cubeShown = true
    const frame = new Float64Array(18)
    const turn = new Matrix4()
    const shift = new Matrix4()
    const pivot = new Vector3()

    /** Add one building to a face's mesh: every vertex of its model, placed on the ball and on the face. */
    const addBuilding = (mesh: PlanetMesh, seed: number, building: Building, even: boolean): void => {
        const model = models[building.kind]
        const index = model?.getIndex()
        const position = model?.getAttribute('position')
        const normal = model?.getAttribute('normal')
        const uv = model?.getAttribute('uv')
        if (!index || !position || !normal || !uv) {
            return
        }
        buildingFrame(seed, building, even, frame)
        const cos = Math.cos(building.turnRad)
        const sin = Math.sin(building.turnRad)
        for (let k = 0; k < index.count; k++) {
            const from = index.getX(k)
            const v = mesh.vertices
            for (let pass = 0; pass < 2; pass++) {
                const at = pass * 9
                const positions = pass === 0 ? mesh.position : mesh.flatPosition
                const normals = pass === 0 ? mesh.normal : mesh.flatNormal
                const [bx = 0, by = 0, bz = 0, ux = 0, uy = 0, uz = 0, sx = 0, sy = 0, sz = 0] = frame.subarray(at)
                // The third direction: square to sideways and up, as the model's z is to its x and y.
                const wx = sy * uz - sz * uy
                const wy = sz * ux - sx * uz
                const wz = sx * uy - sy * ux
                const place = (x: number, y: number, z: number, scale: number, out: Float32Array): void => {
                    const lx = (x * cos + z * sin) * scale
                    const lz = (-x * sin + z * cos) * scale
                    const ly = y * scale
                    out[v * 3] = sx * lx + ux * ly + wx * lz
                    out[v * 3 + 1] = sy * lx + uy * ly + wy * lz
                    out[v * 3 + 2] = sz * lx + uz * ly + wz * lz
                }
                place(position.getX(from), position.getY(from), position.getZ(from), BUILDING_SCALE, positions)
                positions[v * 3] = (positions[v * 3] ?? 0) + bx
                positions[v * 3 + 1] = (positions[v * 3 + 1] ?? 0) + by
                positions[v * 3 + 2] = (positions[v * 3 + 2] ?? 0) + bz
                place(normal.getX(from), normal.getY(from), normal.getZ(from), 1, normals)
            }
            mesh.uv[v * 2] = uv.getX(from)
            mesh.uv[v * 2 + 1] = uv.getY(from)
            mesh.lensColor.set(BUILDING_LENS, v * 3)
            // Half way between two grid lines, everywhere: no line is drawn on a building.
            mesh.grid[v * 2] = 0.5
            mesh.grid[v * 2 + 1] = 0.5
            mesh.vertices += 1
        }
    }

    return {
        unfold,
        rebuild(seed, cube, even) {
            cubeShown = cube
            net.visible = cube
            map.visible = !cube
            for (const mesh of [...faces, map]) {
                mesh.geometry.dispose()
                mesh.geometry = new BufferGeometry()
            }
            if (!cube) {
                const mesh = createPlanetMesh(MAP_COLUMNS * MAP_ROWS * 6)
                const spread = buildFlatMap(seed, mesh)
                map.geometry = toGeometry(mesh)
                return { spread, buildings: 0 }
            }
            const buildings = placeTowns(seed, even)
            let spread: AreaSpread = { smallest: 0, largest: 0, ratio: 1, cells: 0 }
            faces.forEach((face, f) => {
                const here = buildings.filter((building) => building.face === f)
                let vertices = CELLS * CELLS * 6
                for (const building of here) {
                    vertices += models[building.kind]?.getIndex()?.count ?? 0
                }
                const mesh = createPlanetMesh(vertices)
                spread = buildFace(f, seed, even, mesh)
                for (const building of here) {
                    addBuilding(mesh, seed, building, even)
                }
                face.geometry = toGeometry(mesh)
            })
            return { spread, buildings: buildings.length }
        },
        setFold(fold, turnRad) {
            const toCube = ease(fold)
            const toCross = ease(fold - 1)
            const toSheet = ease(fold / 2)
            unfold.flatten.value = cubeShown ? toCube : toSheet
            unfold.grid.value = unfold.flatten.value
            // The cross is four faces tall and the sheet is three planets wide: shrink them to stay on the stage.
            const size = cubeShown ? 1 / (1 + 0.25 * toCube + 1.6 * toCross) : 1 / (1 + 1.5 * toSheet)
            root.scale.setScalar(size)
            root.rotation.y = turnRad
            // The cross's middle is one face below the front face's middle, and a radius in front of the planet's.
            net.position.set(0, RADIUS_M * toCross, -RADIUS_M * toCross)
            hinges.forEach((hinge, face) => {
                const spec = HINGES[face]
                if (spec === undefined) {
                    return
                }
                const angleRad = (spec.turns * toCross * Math.PI) / 2
                if (spec.axis === 'x') {
                    turn.makeRotationX(angleRad)
                } else {
                    turn.makeRotationY(angleRad)
                }
                // Turn about the hinge's line: bring the line to the origin, turn, and put it back.
                pivot.set(spec.pivot[0], spec.pivot[1], spec.pivot[2]).multiplyScalar(RADIUS_M)
                hinge.matrix.makeTranslation(pivot).multiply(turn).multiply(shift.makeTranslation(pivot.negate()))
            })
        },
        dispose() {
            gfx.scene.remove(root)
            for (const mesh of [...faces, map]) {
                mesh.geometry.dispose()
            }
            material.dispose()
        },
    }
}
