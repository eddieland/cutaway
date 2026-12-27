import type { WebGLRenderer } from 'three'
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector2 } from 'three'

import type { Body, Face } from '../creature/body.ts'

type Controls = Partial<Pick<Face, 'lidUpper' | 'lidLower' | 'smile' | 'browRaise' | 'browAngle' | 'jaw'>>

/**
 * Small pictures of one face, one for each set of controls, as addresses for an `img`. It draws on the stage's own
 * canvas and reads the corner back at once. The next frame draws over it, so nobody sees it. Call it before a creature
 * moves the body, because it uses the body as it stands.
 */
export function portraits(renderer: WebGLRenderer, body: Body, faces: readonly Controls[], sizePx: number): string[] {
    const home = body.group.parent
    const scene = new Scene()
    scene.background = new Color('#f0c98f')
    const sky = new HemisphereLight('#fff3e2', '#9a6f78', 2)
    const sun = new DirectionalLight('#fff1d6', 2.6)
    sun.position.set(-3, 5, 5)
    scene.add(sky, sun, body.group)
    const { headM, face } = body.size
    const camera = new PerspectiveCamera(24, 1, 0.05, 20)
    const away = headM * 9.2
    camera.position.set(face.x + away * 0.24, face.y + headM * 0.25, face.z + away)
    camera.lookAt(face.x, face.y - headM * 0.02, face.z)

    const canvas = document.createElement('canvas')
    canvas.width = sizePx
    canvas.height = sizePx
    const pen = canvas.getContext('2d')
    const size = renderer.getSize(new Vector2())
    const ratio = renderer.getPixelRatio()
    renderer.setPixelRatio(1)
    const { domElement } = renderer
    renderer.setSize(sizePx, sizePx, false)
    const out = faces.map((controls) => {
        Object.assign(body.face, { lidUpper: [0, 0], lidLower: [0, 0], jaw: 0, ...controls })
        body.face.apply()
        renderer.render(scene, camera)
        pen?.drawImage(domElement, 0, 0, sizePx, sizePx)
        return canvas.toDataURL('image/webp', 0.9)
    })
    renderer.setPixelRatio(ratio)
    renderer.setSize(size.x, size.y, false)
    home?.add(body.group)
    return out
}
