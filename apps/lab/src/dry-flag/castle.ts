import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three'
import type { Scene } from 'three'

const TAU = 2 * Math.PI
const KEEP_Z = -0.45
const KEEP_TOP = 5.45

/** The molds share a single draw. The last two coordinates hold baked shade and the moment each part gives way. */
class Mold {
    points: number[] = []
    uv: number[] = []
    indices: number[] = []

    patch(
        columns: number,
        rows: number,
        sample: (u: number, v: number) => [number, number, number, number, number],
    ): void {
        for (let v = 0; v <= rows; v++) {
            for (let u = 0; u <= columns; u++) {
                const n = this.points.length / 3
                const [x, y, z, a, b] = sample(u, v)
                this.points.push(x, y, z)
                this.uv.push(a, b)
                if (u && v) {
                    const prev = n - columns - 1
                    this.indices.push(prev - 1, prev, n, n, n - 1, prev - 1)
                }
            }
        }
    }

    geometry(): BufferGeometry {
        const geometry = new BufferGeometry()
        geometry.setIndex(this.indices)
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.points), 3))
        geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2))
        return geometry
    }
}

/** Slightly splayed, like a shape pressed out of a toy bucket. Also used for the small blocks along the top. */
function block(
    mold: Mold,
    x: number,
    z: number,
    yaw: number,
    width: number,
    depth: number,
    bottom: number,
    top: number,
    flare: number,
    delay: number,
): void {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    mold.patch(8, 3, (i, row) => {
        const inset = row === 0 ? -flare : row === 1 ? 0 : 0.07
        const w = width / 2 - inset
        const d = row === 3 ? 0 : depth / 2 - inset
        const edge = row === 3 ? 0 : 0.08
        const u = [w - edge, w, w, w - edge, -w + edge, -w, -w, -w + edge, w - edge][i] ?? 0
        const v = [d, d - edge, -d + edge, -d, -d, -d + edge, d - edge, d, d][i] ?? 0
        const y = row === 0 ? bottom : row === 1 ? top - 0.08 : top
        return [x + u * c + v * s, y, z - u * s + v * c, row === 0 ? 0.78 : 1, delay]
    })
}

/** A fingertip hollow. Wrap it round the taper of its tower so the sides don't float in front of the sand. */
function arch(
    mold: Mold,
    x: number,
    z: number,
    centerY: number,
    depth: number,
    yaw: number,
    radius: number,
    delay: number,
    flat: boolean,
): void {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    mold.patch(12, 4, (i, row) => {
        const angle = (Math.PI * (i - 1)) / 10
        const r = radius * ([1.35, 1.16, 1, 0.86, 0][row] ?? 0)
        const u = i === 0 ? r : i === 12 ? -r : r * Math.cos(angle)
        const dy = i === 0 || i === 12 ? -radius * 1.82 : r * Math.sin(angle)
        const face = flat ? depth : Math.sqrt(depth * depth - u * u)
        const v = face - dy * 0.12 + ([0, 0.32, 0.27, 0.1, 0.1][row] ?? 0) * radius
        const shade = [0.92, 1.07, 0.78, 0.32, 0.22][row] ?? 1
        return [x + u * c + v * s, centerY + dy, z - u * s + v * c, shade, delay]
    })
}

function tower(mold: Mold, x: number, z: number, lip: number, r: number, delay: number, keep = false): void {
    // Height above the lip, radius and occlusion. The narrow bead catches a stripe of sunset.
    const profile = [
        [-lip - 1.4, r + 0.9, 0.68],
        [-lip + 0.36, r + lip * 0.12, 0.96],
        [-0.47, r, 0.95],
        [-0.37, r, 0.69],
        [-0.28, r + 0.13, 0.98],
        [-0.07, r + 0.12, 1],
        [0, r + 0.045, 1],
        [0, r - 0.34, 0.85],
        [-0.14, r - 0.45, 0.65],
        [-0.15, 0, 0.92],
    ]
    mold.patch(28, profile.length - 1, (i, j) => {
        const a = (TAU * i) / 28
        const [y = 0, radius = 0, shade = 1] = profile[j] ?? []
        return [x + radius * Math.sin(a), y + lip, z + radius * Math.cos(a), shade, delay]
    })

    const count = keep ? 8 : 6
    for (let i = 0; i < count; i++) {
        const a = (i * TAU) / count + x * 0.17
        const offset = r - 0.19
        const height = (keep ? 0.69 : 0.54) + 0.05 * Math.sin(i * 7 + x)
        block(
            mold,
            x + offset * Math.sin(a),
            z + offset * Math.cos(a),
            a,
            keep ? 0.69 : 0.55,
            0.49,
            lip - 0.08,
            lip + height,
            0.06,
            Math.max(0, delay - 0.06 + 0.04 * Math.cos(a)),
        )
    }
    for (const angle of keep ? [-0.45, 0.45] : [0.05]) {
        arch(mold, x, z, lip - 0.96, r + 0.116, angle, keep ? 0.24 : 0.18, delay, false)
    }
}

function fortress(): BufferGeometry {
    const mold = new Mold()
    tower(mold, 0, KEEP_Z, KEEP_TOP, 1.53, 0.39, true)
    for (const sign of [-1, 1]) {
        block(mold, 2.95 * sign, 0, Math.PI / 2, 4.4, 0.94, -1.3, 1.84, 0.48, 0.12)
        tower(mold, 2.95 * sign, -2, 3.05 + 0.12 * sign, 1.01, sign < 0 ? 0.1 : 0.01)
        tower(mold, 2.95 * sign, 2.02, 2.62 - 0.12 * sign, 1.08, sign < 0 ? 0.28 : 0.19)
    }
    block(mold, 0, 2.46, 0, 5.3, 1.1, -1.3, 1.96, 0.45, 0.3)
    for (const x of [-1.35, -0.45, 0.45, 1.35]) {
        block(mold, x, 2.67, 0, 0.54, 0.56, 1.87, 2.38, 0.06, 0.22 + x * 0.04)
    }
    arch(mold, 0, 2.46, 0.72, 0.72, 0, 0.65, 0.3, true)
    // A scallop shell pressed into the keep. Negative shade marks the pearl-colored ridges.
    mold.patch(32, 4, (i, j) => {
        const angle = 2.14 * (i / 32 - 0.5)
        const ridge = 0.5 - Math.cos((TAU * i) / 4) * 0.5
        const r = (0.03 + j / 4) * (0.78 + 0.07 * ridge)
        const x = Math.sin(angle) * r
        const y = 2.74 + Math.cos(angle) * r
        const z = 1.48 - (y - 2.74) * 0.16 - x * x * 0.22 + (0.12 + 0.16 * ridge) * Math.sin((j * Math.PI) / 4)
        return [x, y, z, -(0.48 + ridge * 0.49), 0.32]
    })
    return mold.geometry()
}

const sandVertex = `
uniform float farewell;
varying vec3 p;
varying float shade;
void main(){
    // Soften the ruler-straight edges. Higher parts crumble outwards as the bottom washes away.
    vec3 at = position;
    at += 0.033*sin(at.zxy * 3.4 + at.yzx * 1.4) + 0.022*sin(at.xyz * 7.1);
    float fall = smoothstep(uv.y, uv.y + 0.39, farewell);
    float h = max(0.,at.y);
    at.xz += h * fall * (0.10*at.xz + 0.12*sin(at.zx*3.) + vec2(0.06,-0.14));
    at.y -= (h + 1.) * fall;
    p = mat3(modelMatrix)*at / length(modelMatrix[0].xyz);
    shade = uv.x * (1.-0.42*fall);
    gl_Position = projectionMatrix*modelViewMatrix*vec4(at,1.);
}
`
const sandFragment = `
varying vec3 p;
varying float shade;
void main(){
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float light = dot(n, vec3(-0.69,0.63,-0.37));
    float sky = smoothstep(-0.2,0.98,n.y);
    vec3 amber = mix(vec3(0.75,0.43,0.30),vec3(1.,0.72,0.39),smoothstep(-0.78,0.36,light));
    amber = mix(amber,vec3(1.,0.93,0.64),smoothstep(0.1,0.86,light));
    amber += vec3(0.04,0.06,0.06)*sky;
    float base = smoothstep(-0.3,0.92,p.y);
    // Soft occlusion where towers meet walls, and the shadow the tall central keep casts across the gate.
    float court = 1.-smoothstep(1.6,3.5,length(p.xz));
    float low = 1.-smoothstep(1.7,3.55,p.y);
    float keep = 1.-smoothstep(1.3,2.05,length(p.xz-vec2(2.38,1.2)));
    float ao = shade * (0.65 + 0.35 * base) * (1.-(0.31*court+0.26*keep)*low);
    vec3 color = mix(vec3(0.19,0.08,0.14),amber,ao);
    if(shade < 0.) {
        color = mix(vec3(0.83,0.34,0.21),vec3(1.,0.95,0.75),-shade*0.89+0.32*light);
    }
    vec3 g = fract(floor(p*27.) * vec3(0.103,0.104,0.097));
    g += dot(g, g.yzx + 33.33);
    float grain = fract((g.x + g.y) * g.z);
    color += ao * (grain - 0.45) * 0.103;
    gl_FragColor = vec4(color,1.);
}
`

function pennant(): BufferGeometry {
    const mold = new Mold()
    // Driftwood stem and two short loops of string. Negative u separates wood and thread from the cloth.
    mold.patch(12, 7, (i, j) => {
        const a = (TAU * i) / 12
        const y = [-0.43, 0.49, 0.7, 2.52, 4.46, 4.52, 4.69, 4.78][j] ?? 0
        const r = [0.115, 0.1, 0.095, 0.086, 0.08, 0.14, 0.13, 0][j] ?? 0
        return [r * Math.cos(a), y, r * Math.sin(a), -1, 0.62 - 0.35 * Math.cos(a)]
    })
    for (const h of [2.23, 4.24]) {
        mold.patch(12, 1, (i, j) => [
            0.116 * Math.cos((TAU * i) / 12),
            h + 0.13 * j,
            0.116 * Math.sin((TAU * i) / 12),
            -1,
            1.24,
        ])
    }
    mold.patch(36, 12, (i, j) => {
        const u = i / 36
        const v = j / 12
        const notch = (1 - Math.abs(2 * v - 1)) * u ** 5
        return [0.08 + 3.83 * u - 0.94 * notch, 3.3 + (v - 0.5) * (2.21 - 0.51 * u), 0, u, v]
    })
    return mold.geometry()
}

const silkVertex = `
uniform float time;
uniform float afloat;
varying vec2 stitch;
varying float fold;
void main(){
    vec3 p = position;
    stitch = uv;
    float u = max(0.,uv.x);
    float phase = p.x*2.28 - time*5.57 + 0.8*sin(time*2.6) + uv.y*0.68;
    float breeze = sin(p.x*1.38 - time*3.75);
    p.z += sqrt(u)*(0.41*sin(phase) + 0.23*breeze)*(1.-0.89*afloat);
    p.y += u * (0.28*breeze + 0.11*sin(phase*1.56) + 0.08);
    p.x += u * (0.15*breeze - 0.07*sin(phase));
    fold = 0.66 - 0.29*cos(phase) + 0.07*breeze;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`
const silkFragment = `
varying vec2 stitch;
varying float fold;
void main(){
    vec3 dye = mix(vec3(0.8,0.01,0.09), vec3(1.12,0.32,0.11), fold);
    float radius = length((stitch - vec2(0.306,0.5))*vec2(1.84,1.));
    vec3 thread = vec3(1.13,0.99,0.73)*(0.84+0.21*fold);
    dye = mix(dye,thread,1.-smoothstep(0.21,0.235,radius));
    dye += 0.15 * smoothstep(0.93,1.,stitch.y);
    if(stitch.x<0.) dye = vec3(0.14,0.04,0.01)+vec3(0.78,0.51,0.23)*stitch.y;
    gl_FragColor = vec4(dye,1.);
}
`

const ease = (x: number): number => {
    const t = Math.min(1, Math.max(0, x))
    return t * t * (3 - 2 * t)
}

export function createCastle(scene: Scene) {
    const tide = { value: 0 }
    const time = { value: 0 }
    const afloat = { value: 0 }
    const walls = new Mesh(
        fortress(),
        new ShaderMaterial({
            vertexShader: sandVertex,
            fragmentShader: sandFragment,
            uniforms: { farewell: tide },
            side: DoubleSide,
        }),
    )
    walls.name = 'dry-flag-castle'
    walls.rotation.y = -0.19
    walls.frustumCulled = false
    const flag = new Mesh(
        pennant(),
        new ShaderMaterial({
            vertexShader: silkVertex,
            fragmentShader: silkFragment,
            uniforms: { time, afloat },
            side: DoubleSide,
        }),
    )
    flag.name = 'dry-flag-pennant'
    flag.frustumCulled = false
    scene.add(walls, flag)

    // A little companion at the water's edge teaches the stakes using the same molds
    // and the same local water depth as the big keep.
    const little = new Mesh(walls.geometry, walls.material.clone())
    const streamer = new Mesh(flag.geometry, flag.material.clone())
    little.name = 'dry-flag-outpost'
    streamer.name = 'dry-flag-outpost-pennant'
    little.scale.setScalar(0.41)
    streamer.scale.setScalar(0.55)
    little.rotation.y = 0.18
    const sink = { value: 0 }
    const drift = { value: 0 }
    little.material.uniforms = { farewell: sink }
    streamer.material.uniforms = { time, afloat: drift }
    scene.add(little, streamer)

    function outpost(fall: number, base: number, surface: number) {
        little.visible = fall < 0.72
        streamer.visible = fall < 1
        sink.value = ease(fall * 2.1)
        drift.value = ease(fall * 2.4)
        const x = 10
        const z = -13
        little.position.set(x, base, z)
        const y = (base + 2.23) * (1 - drift.value) + drift.value * (surface + 0.16)
        streamer.position.set(x + fall * 2, y - ease((fall - 0.8) * 5), z + 2.9 * Math.sin(fall * 4))
        streamer.rotation.set(-1.48 * drift.value, 0, -0.07 - 0.5 * drift.value)
    }
    function draw(timeS: number, baseY: number, farewell: number, fear: number) {
        time.value = timeS
        tide.value = farewell
        walls.position.y = baseY
        walls.visible = farewell < 0.8

        const release = ease((farewell - 0.39) / 0.28)
        afloat.value = release
        const adrift = ease((farewell - 0.61) / 0.39)
        const y = KEEP_TOP * (1 - release) + (2.3 * farewell + 0.14 + 0.04 * Math.sin(timeS * 3.8)) * release
        flag.position.set(0.08 + adrift * 1.4, baseY + y, KEEP_Z + adrift * 3.6)
        const tremble = 0.085 * fear * Math.sin(timeS * 32)
        flag.rotation.set(-release * 1.56, 0, tremble - 0.067 + release * (-0.39 + 0.13 * Math.sin(timeS * 2.19)))
    }
    return { draw, outpost }
}
