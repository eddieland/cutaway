import { BufferGeometry, CanvasTexture, ShaderMaterial } from 'three'
import type { Scene } from 'three'

import { createRng } from '@cutaway/core'

import { add, Paint } from './paint.ts'

export function surface(w: number, h: number): CanvasRenderingContext2D {
    const paper = document.createElement('canvas')
    paper.width = w
    paper.height = h
    const ctx = paper.getContext('2d')
    if (!ctx) {
        throw new Error('Canvas unavailable')
    }
    return ctx
}

// A cylindrical matte painting. One pixel per milliradian, with three washes of
// increasingly distant peaks and breaks in the clouds cut out of the sun.
function panorama(): CanvasTexture {
    const c = surface(4096, 1024)
    const random = createRng(719)
    const paint = c.createLinearGradient(0, 80, 0, 670)
    paint.addColorStop(0, '#384781')
    paint.addColorStop(0.33, '#876098')
    paint.addColorStop(0.59, '#ef7792')
    paint.addColorStop(0.8, '#ffab79')
    paint.addColorStop(1, '#ffe79a')
    c.fillStyle = paint
    c.fillRect(0, 0, 4096, 1024)
    const sx = 2404
    const sy = 510
    const glow = c.createRadialGradient(sx, sy, 52, sx, sy, 495)
    glow.addColorStop(0, '#fff197')
    glow.addColorStop(0.19, '#ffbf66d9')
    glow.addColorStop(1, '#ff856200')
    c.fillStyle = glow
    c.fillRect(sx - 500, sy - 500, 1000, 1000)
    function disc(x: number, y: number, r: number, color: string): void {
        c.beginPath()
        c.fillStyle = color
        c.arc(x, y, r, 0, Math.PI * 2)
        c.fill()
    }
    disc(sx, sy, 95, '#fffbc424')
    disc(sx, sy, 79, '#ffffd6')
    for (let i = 0; i < 125; i++) {
        const x = random.int(4096)
        const y = random.range(130, 595)
        const w = random.range(50, 410)
        const h = random.range(1, 13)
        c.save()
        c.translate(x, y)
        c.rotate(Math.sin((x - sx) * 0.003) * -0.067)
        const cloud = c.createLinearGradient(0, -h, 0, h)
        cloud.addColorStop(0, '#fff4cf00')
        cloud.addColorStop(0.82, '#ffd39c65')
        cloud.addColorStop(1, '#fff4cb96')
        c.fillStyle = cloud
        c.beginPath()
        c.moveTo(-w / 2, h)
        c.lineTo(-w * 0.08, -h * 0.5)
        c.lineTo(0, -h * 0.3)
        c.lineTo(w * 0.12, -h)
        c.lineTo(w * 0.26, 0)
        c.lineTo(w * 0.5, h * 0.75)
        c.fill()
        c.restore()
    }
    for (const offset of [12, 27, 39, 49, 60, 70]) {
        c.fillStyle = '#ffd982'
        c.fillRect(sx - 85, sy + offset, 170, offset / 14)
    }
    for (let layer = 0; layer < 4; layer++) {
        const base = 577 + layer * 42
        const rgb = ['#db7382', '#b05d82', '#734f78', '#4a4266'][layer] ?? ''
        const ridge = c.createLinearGradient(0, base - 60, 0, base + 80)
        ridge.addColorStop(0, rgb)
        ridge.addColorStop(1, '#ffb378')
        c.fillStyle = ridge
        c.beginPath()
        c.moveTo(0, 1024)
        for (let x = 0; x <= 4100; x += 5) {
            const cut = 1 - 0.84 * Math.exp(-(((x - sx) / 195) ** 2))
            const y =
                base +
                9 -
                Math.abs(
                    73 * Math.sin(x * 0.007 + layer * 4) +
                        24 * Math.cos(x * 0.025) +
                        15 * Math.sin(x * 0.055 - layer * 3) +
                        random.range(-5, 5),
                ) *
                    cut
            c.lineTo(x, y)
        }
        c.lineTo(4100, 1024)
        c.fill()
    }
    const mist = c.createRadialGradient(sx, sy, 20, sx, sy, 455)
    mist.addColorStop(0, '#fffec800')
    mist.addColorStop(0.13, '#ffcc7500')
    mist.addColorStop(0.25, '#ffcc759a')
    mist.addColorStop(1, '#ff986200')
    c.fillStyle = mist
    c.fillRect(sx - 500, sy - 500, 1000, 1000)
    for (let i = 0; i < 16; i++) {
        const x = 2190 + random.range(-55, 60)
        const y = 488 + random.range(-28, 20) + 0.26 * (x - 2190)
        const r = random.range(1, 4)
        c.fillStyle = '#633550'
        c.beginPath()
        c.moveTo(x - r, y - r * 0.55)
        c.lineTo(x, y - r * 0.18)
        c.lineTo(x + r, y - r * 0.72)
        c.lineTo(x, y + 0.7)
        c.fill()
    }
    return new CanvasTexture(c.canvas)
}

export function sky(scene: Scene): void {
    const art = new Paint()
    art.quad(0, [-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0])
    const geo = new BufferGeometry()
    art.finish(geo)
    const mesh = add(
        scene,
        'afterglow',
        geo,
        new ShaderMaterial({
            uniforms: { matte: { value: panorama() } },
            depthWrite: false,
            vertexShader: `
            varying vec3 ray;
            void main(){
                ray=vec3(position.xy / vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.)*mat3(viewMatrix);
                gl_Position=vec4(position.xy,1.,1.);
            }
        `,
            fragmentShader: `
            uniform sampler2D matte;
            varying vec3 ray;
            void main(){
                vec2 a=vec2(atan(ray.x,-ray.z),asin(normalize(ray).y));
                gl_FragColor=texture2D(matte,vec2(.5,.3555)+a*vec2(.25,1.));
            }
        `,
        }),
    )
    mesh.renderOrder = 8
}
