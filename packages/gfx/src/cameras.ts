import { Matrix4, PerspectiveCamera } from 'three'

/**
 * Two cameras, on purpose. The culling camera decides what gets submitted. The view camera
 * decides where you look from. Normally they are the same camera. Freeze detaches them: the
 * culling camera stays where the player is while the view becomes the observer, and you can
 * see exactly which wedge of the world is being drawn.
 */
export class Cameras {
    /** Where the technique looks from. Player rigs drive this one. */
    readonly cull = new PerspectiveCamera(60, 1, 0.1, 100)
    /** The outside viewpoint. Only used while frozen. */
    readonly observer = new PerspectiveCamera(50, 1, 0.5, 2000)
    frozen = false

    /** World to clip space for the culling camera. Column-major, refreshed by `update`. */
    readonly cullViewProjection = new Matrix4()
    readonly cullViewProjectionInverse = new Matrix4()

    constructor() {
        this.cull.name = 'cull-camera'
        this.observer.name = 'observer-camera'
        // The observer also sees layer 1, where X-ray-only objects (ghosts, frusta) live.
        this.observer.layers.enable(1)
    }

    /** What the main viewport renders from. */
    get view(): PerspectiveCamera {
        return this.frozen ? this.observer : this.cull
    }

    /** Call after the rigs have moved the cameras and before culling. */
    update(): void {
        this.cull.updateMatrixWorld()
        this.observer.updateMatrixWorld()
        this.cullViewProjection.multiplyMatrices(this.cull.projectionMatrix, this.cull.matrixWorldInverse)
        this.cullViewProjectionInverse.copy(this.cullViewProjection).invert()
    }
}
