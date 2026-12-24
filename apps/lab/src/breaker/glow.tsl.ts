/** The last step of a frame: whatever is brighter than white, the lit lip above all, bleeds light around it. */
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { pass } from 'three/tsl'
import type { Camera, Scene, WebGPURenderer } from 'three/webgpu'
import { RenderPipeline } from 'three/webgpu'

export function createGlow(renderer: WebGPURenderer, scene: Scene, camera: Camera): RenderPipeline {
    const color = pass(scene, camera).getTextureNode()
    return new RenderPipeline(renderer, color.add(bloom(color, 0.24, 0.6, 1.1)))
}
