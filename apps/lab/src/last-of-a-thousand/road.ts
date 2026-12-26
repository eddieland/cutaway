import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, RepeatWrapping, ShaderMaterial } from 'three'
import type { Scene } from 'three'

import { createRng } from '@cutaway/core'

import { east, heading, height, north } from './course.ts'
import { add, atmosphere } from './paint.ts'
import { surface } from './sky.ts'

function tarmac(): CanvasTexture {
    const c = surface(1024, 2048)
    const rng = createRng(781)
    const chalk = '#ffe4c4'
    c.fillStyle = '#434059'
    c.fillRect(0, 0, 1024, 2048)
    for (let i = 0; i < 1550; i++) {
        c.fillStyle = rng.chance(0.5) ? '#ffdab409' : '#12132a12'
        c.fillRect(rng.int(1024), rng.int(2048), rng.range(0.3, 8), rng.range(6, 480))
    }
    for (let i = 0; i < 65; i++) {
        c.strokeStyle = rng.chance(0.55) ? '#211b3028' : '#231d3818'
        c.lineWidth = rng.range(3, 13)
        const x = rng.int(1024)
        const y = rng.int(2880) - 660
        const dx = rng.range(-130, 130)
        for (const w of [-44, 44]) {
            c.beginPath()
            c.moveTo(x + w, y)
            c.quadraticCurveTo(x + w, y + 276, x + w + dx, y + 650)
            c.stroke()
        }
    }
    for (const side of [0, 1]) {
        c.save()
        if (side) {
            c.translate(1024, 0)
            c.scale(-1, 1)
        }
        for (let i = 0; i < 16; i++) {
            c.fillStyle = i % 2 === 0 ? chalk : '#ef4846'
            c.fillRect(0, i * 128, 34, 128)
        }
        c.fillStyle = '#2d253b55'
        for (let i = 0; i < 2048; i += 16) {
            c.fillRect(0, i, 32, 3)
        }
        c.fillStyle = chalk
        c.fillRect(46, 0, 9, 2048)
        c.fillStyle = '#f8c985af'
        c.fillRect(63, 0, 3, 2048)
        c.restore()
    }
    for (let i = 0; i < 86000; i++) {
        c.fillStyle = rng.chance(0.5) ? '#ffe2c52b' : '#18162a40'
        c.fillRect(rng.int(1024), rng.int(2048), rng.range(0.4, 2), rng.range(0.4, 3))
    }
    const map = new CanvasTexture(c.canvas)
    map.wrapT = RepeatWrapping
    map.anisotropy = 2
    return map
}

function ground(s: number, lateral: number): number {
    const d = Math.max(0, Math.abs(lateral) - 12)
    return (
        height(s) +
        Math.min(1, d / 24) *
            (0.038 * d +
                Math.sin(s * 0.024 + lateral * 0.03) * d * 0.155 +
                Math.cos(s * 0.044 + lateral * 0.11) * d * 0.045) -
        Math.max(0, d - 84) * 0.55
    )
}

const STEP_M = 4
const START_M = -120
const sections = 4800
const cross = [-190, -112, -67, -42, -26, -18, -12, -10.5, -8, 8, 10.5, 12, 18, 26, 42, 67, 112, 190]
const stride = (cross.length - 1) * 6

/** Follow the actual facets under the tree roots, including the coarse outer slopes. */
export function surfaceHeight(s: number, l: number): number {
    let i = 1
    while (i < cross.length && (cross[i] ?? 0) < l) {
        i++
    }
    const lo = cross[i - 1] ?? l
    const hi = cross[i] ?? l
    const t = (l - lo) / (hi - lo)
    return ground(s, lo) * (1 - t) + ground(s, hi) * t
}

/** A continuous ribbon. A scrolling index range leaves all the hills in GPU memory. */
export function road(scene: Scene, mask: CanvasRenderingContext2D): (s: number) => void {
    const geo = new BufferGeometry()
    const length = sections * cross.length
    const position = new BufferAttribute(new Float32Array(length * 3), 3)
    const uv = new BufferAttribute(new Float32Array(length * 2), 2)
    const index = new Uint32Array((sections - 1) * stride)
    let j = 0
    for (let i = 0; i < sections; i++) {
        const s = START_M + i * STEP_M
        const x = east(s)
        const z = north(s)
        const a = heading(s)
        for (let k = 0; k < cross.length; k++) {
            const l = cross[k] ?? 0
            const n = i * cross.length + k
            position.setXYZ(n, x + l * Math.cos(a), ground(s, l), z + l * Math.sin(a))
            uv.setXY(n, l, s)
            if (i > 0 && k > 0) {
                const other = n - cross.length
                index[j++] = other - 1
                index[j++] = n
                index[j++] = n - 1
                index[j++] = other - 1
                index[j++] = n
                index[j++] = other
            }
        }
    }
    geo.setAttribute('position', position)
    geo.setAttribute('uv', uv)
    geo.setIndex(new BufferAttribute(index, 1))
    add(
        scene,
        'switchgrass',
        geo,
        new ShaderMaterial({
            uniforms: { asphalt: { value: tarmac() }, shadows: { value: new CanvasTexture(mask.canvas) } },
            side: DoubleSide,
            vertexShader: `
            varying vec2 st;
            varying vec3 vWorld;
            varying vec3 grass;
            void main(){
                vWorld=position;
                st=uv;
                float x=uv.x;
                float s=uv.y;
                float sun=.48+.3*sin(.05*s+.14*x)+.16*cos(.38*x-.095*s)+.13*sin(s*4.);
                grass=mix(vec3(.34,.29,.28),vec3(.95,.68,.29),sun);
                if(abs(x)<11.) grass+=vec3(.13,.08,.02);
                if(abs(x)>60.) grass*=vec3(.74,.66,.96);
                gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(position-cameraPosition),1.);
            }
        `,
            fragmentShader: `
            ${atmosphere}
            varying vec2 st;
            varying vec3 vWorld;
            varying vec3 grass;
            uniform sampler2D asphalt;
            uniform sampler2D shadows;
            void main(){
                vec3 ray=normalize(vWorld-cameraPosition);
                float shine=pow(max(0.,dot(ray.xz,vec2(.358,-.933))),26.);
                float x=abs(st.x);
                float s=st.y;
                vec3 color=grass;
                if(x<=8.){
                    color=texture2D(asphalt,vec2(st.x/16.+.5,s/32.)).rgb;
                    float reflection=shine*max(0.,1.+ray.y*1.55);
                    color+=vec3(.42,.205,.106)*reflection;
                    if(s>-5.&&s<180.){
                        float gap=abs(mod(st.x,3.4)-1.7);
                        float mark=mod(s+1.,12.);
                        if((gap<1.35&&mark<.14)||(abs(gap-1.3)<.05&&mark<1.27)){
                            color=mix(color,vec3(1.,.91,.81),.75);
                        }
                    }
                    if(s>47.&&s<48.5){
                        float q=mod(floor(st.x*2.)+floor(s*2.),2.);
                        color=mix(vec3(.12,.09,.18),vec3(.99,.91,.86),q);
                    }
                }
                vec2 atlas=vec2(floor(s/4800.)*256.+128.+st.x,4088.-mod(s,4800.)*.85);
                float shade=texture2D(shadows,atlas/vec2(1024.,4096.)).a;
                color=mix(color,vec3(.16,.12,.23),shade*.52*(1.-smoothstep(80.,100.,x)));
                gl_FragColor=vec4(haze(color,vWorld),1.);
            }
        `,
        }),
    )
    return (s: number) => {
        const first = Math.floor((s - START_M - 42) / STEP_M)
        geo.setDrawRange(first * stride, 210 * stride)
    }
}
