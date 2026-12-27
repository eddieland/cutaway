// The Cutaway checkout has no Babylon installation. This is the small surface C consumes when the parent
// project checks all files. The nested install resolves Babylon first. npm run check forbids this fallback.
declare module '@babylonjs/core/*' {
    export const PointerEventTypes: { POINTERDOWN: number; POINTERMOVE: number; POINTERUP: number }
    export const Constants: {
        TEXTURE_WRAP_ADDRESSMODE: number
        TEXTURE_NEAREST_SAMPLINGMODE: number
        TEXTURETYPE_FLOAT: number
    }
    interface Observable<T> {
        add: (listener: (event: T) => void) => void
    }
    export class Engine {
        constructor(
            canvas: HTMLCanvasElement,
            antialias: boolean,
            options: WebGLContextAttributes & { adaptToDeviceRatio: boolean },
        )
        setSize(width: number, height: number): boolean
        getDeltaTime(): number
        runRenderLoop(callback: () => void): void
        onCanvasBlurObservable: Observable<Engine>
    }
    export class Scene {
        constructor(engine: Engine)
        onPrePointerObservable: Observable<{ type: number; event: MouseEvent }>
        skipPointerMovePicking: boolean
        skipPointerDownPicking: boolean
        skipPointerUpPicking: boolean
        useRightHandedSystem: boolean
        postProcessRenderPipelineManager: {
            addPipeline: (pipeline: PostProcessRenderPipeline) => void
            attachCamerasToRenderPipeline: (name: string, camera: FreeCamera) => void
        }
        whenReadyAsync(): Promise<Scene>
        render(): void
    }
    export class PostProcessRenderPipeline {
        constructor(engine: Engine, name: string)
        addEffect(effect: BloomEffect): void
    }
    export class BloomEffect {
        constructor(scene: Scene, scale: number, weight: number, kernel: number)
        threshold: number
    }
    export class Vector3 {
        static Zero(): Vector3
        static Up(): Vector3
        static CrossToRef(a: Vector3, b: Vector3, result: Vector3): Vector3
        x: number
        y: number
        z: number
        set(x: number, y: number, z: number): this
        setAll(n: number): this
        normalize(): this
        copyFrom(v: Vector3): this
        copyFromFloats(x: number, y: number, z: number): this
    }
    export class Quaternion {
        static Identity(): Quaternion
        static FromRotationMatrixToRef(matrix: Matrix, result: Quaternion): Quaternion
        static RotationQuaternionFromAxisToRef(a: Vector3, b: Vector3, c: Vector3, result: Quaternion): Quaternion
        static SlerpToRef(a: Quaternion, b: Quaternion, t: number, result: Quaternion): Quaternion
        set(x: number, y: number, z: number, w: number): this
    }
    export class Matrix {
        static Identity(): Matrix
        static LookAtRHToRef(a: Vector3, b: Vector3, c: Vector3, result: Matrix): Matrix
        invert(): this
    }
    export class FreeCamera {
        constructor(name: string, position: Vector3, scene: Scene)
        minZ: number
        maxZ: number
        fov: number
        rotationQuaternion: Quaternion | null
        position: Vector3
    }
    export class TransformNode {
        constructor(name: string, scene: Scene)
        rotationQuaternion: Quaternion | null
        position: Vector3
        rotation: Vector3
        scaling: Vector3
        name: string
        parent: TransformNode | null
        setEnabled(enabled: boolean): void
    }
    export class Mesh extends TransformNode {
        material: StandardMaterial | ShaderMaterial | null
        isVisible: boolean
        alwaysSelectAsActiveMesh: boolean
        setVerticesData(kind: string, data: Float32Array | number[], updatable: boolean, stride: number): Mesh
        setIndices(data: Uint32Array | number[]): Mesh
    }
    export function CreateBox(name: string, options: { size?: number }, scene: Scene): Mesh
    export function CreateSphere(name: string, options: { diameter: number; segments: number }, scene: Scene): Mesh
    export class StandardMaterial {
        constructor(name: string, scene: Scene)
        disableLighting: boolean
        backFaceCulling: boolean
        emissiveColor: { set: (r: number, g: number, b: number) => void }
    }
    export class ShaderMaterial {
        constructor(
            name: string,
            scene: Scene,
            shader: { vertexSource: string; fragmentSource: string },
            options: {
                attributes: string[]
                defines: string[]
                uniforms: string[]
                samplers: string[]
            },
        )
        backFaceCulling: boolean
        setTexture(name: string, t: RawTexture): this
        setFloat(name: string, value: number): this
        setVector3(name: string, v: Vector3): this
        setArray3(name: string, v: number[]): this
    }
    export class RawTexture {
        static CreateRGBATexture(
            data: ArrayBufferView,
            width: number,
            height: number,
            scene: Scene,
            mipmaps: boolean,
            invertY: boolean,
            sampling?: number,
            type?: number,
        ): RawTexture
        update(data: ArrayBufferView): void
        wrapU: number
        wrapV: number
        anisotropicFilteringLevel: number
    }
}
