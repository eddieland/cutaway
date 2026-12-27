import { TextureLoader, RepeatWrapping } from 'three'

const loader = new TextureLoader()
export const [panorama, fabric] = await Promise.all([
    loader.loadAsync(new URL('./art/afternoon.png', import.meta.url).href),
    loader.loadAsync(new URL('./art/cloth.png', import.meta.url).href),
])
panorama.name = 'sunloop-afternoon'
panorama.wrapS = RepeatWrapping
fabric.name = 'sunloop-fabric'
