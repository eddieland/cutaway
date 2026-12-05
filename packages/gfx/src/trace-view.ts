import { Mesh, PlaneGeometry } from 'three'
import type { Material, PerspectiveCamera, Scene, Texture } from 'three'

import { TraceFrame } from './trace-frame.ts'

/** How far in front of the camera its screen is held, in meters. */
export const TRACE_SCREEN_M = 1.5

/**
 * The two pictures a traced exhibit shows, and the rectangles they are shown on (docs/ROADMAP.md, Track R).
 *
 * `picture` is the camera's: it is stretched on a screen held `TRACE_SCREEN_M` in front of the camera, which fills
 * that camera's view exactly, so the canvas shows the traced picture and nothing else. `overview` is the
 * observer's, used while the camera is frozen: the same town traced again from outside, on a backdrop that fills
 * the observer's view and sits behind everything, so that debug lines drawn in the world lie over it. From outside,
 * the camera's own screen is still there, a small rectangle in the world with its picture on it.
 *
 * No triangle of the town is ever drawn: both views are rays.
 */
export class TraceView {
    readonly picture: TraceFrame
    readonly overview: TraceFrame
    readonly #scene: Scene
    readonly #geometry = new PlaneGeometry(1, 1)
    readonly #screen: Mesh
    readonly #backdrop: Mesh
    readonly #materials: Material[]

    /** `show` makes the material a picture is shown with, from its texture. */
    constructor(name: string, scene: Scene, rays: Material, show: (picture: Texture) => Material) {
        this.#scene = scene
        this.picture = new TraceFrame(name, rays)
        this.overview = new TraceFrame(`${name}-overview`, rays)
        const screenMaterial = show(this.picture.texture)
        const backdropMaterial = show(this.overview.texture)
        backdropMaterial.depthTest = false
        backdropMaterial.depthWrite = false
        this.#materials = [screenMaterial, backdropMaterial]

        this.#screen = new Mesh(this.#geometry, screenMaterial)
        this.#screen.name = `${name}-screen`
        this.#screen.frustumCulled = false
        this.#backdrop = new Mesh(this.#geometry, backdropMaterial)
        this.#backdrop.name = `${name}-backdrop`
        this.#backdrop.frustumCulled = false
        this.#backdrop.renderOrder = -10
        // Only the observer sees the backdrop.
        this.#backdrop.layers.set(1)
        scene.add(this.#screen, this.#backdrop)
    }

    /** Put the screen in front of `camera` and the backdrop in front of `observer`, each filling its view. */
    hold(camera: PerspectiveCamera, observer: PerspectiveCamera, frozen: boolean): void {
        TraceView.#fill(this.#screen, camera, TRACE_SCREEN_M)
        this.#backdrop.visible = frozen
        TraceView.#fill(this.#backdrop, observer, observer.near * 2)
    }

    static #fill(mesh: Mesh, camera: PerspectiveCamera, distanceM: number): void {
        const halfHeight = distanceM * Math.tan((camera.fov * Math.PI) / 360)
        mesh.quaternion.copy(camera.quaternion)
        mesh.position.set(0, 0, -distanceM).applyQuaternion(camera.quaternion).add(camera.position)
        mesh.scale.set(halfHeight * 2 * camera.aspect, halfHeight * 2, 1)
    }

    dispose(): void {
        this.#scene.remove(this.#screen, this.#backdrop)
        this.picture.dispose()
        this.overview.dispose()
        this.#geometry.dispose()
        for (const material of this.#materials) {
            material.dispose()
        }
    }
}
