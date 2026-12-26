import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    DynamicDrawUsage,
    LinearFilter,
    Mesh,
    RepeatWrapping,
    ShaderMaterial,
    Vector2,
    Vector3,
} from 'three'
import type { Scene } from 'three'

import { createRng } from '@cutaway/core'

import { HALF, WIDTH, OFFSHORE, ROWS, LOW, HZ } from './tide.ts'
import type { Beach } from './tide.ts'

// A repeatable tile of smooth ripples, fine grit, and the boundaries between bubbles.
// Compute the nearest two bubble centers once, not for every pixel in every frame.
function makeNoise(): DataTexture {
    const n = 256
    const rng = createRng(319)
    const data = new Uint8Array(n * n * 4)
    const lattice = Float32Array.from({ length: n * n }, () => rng.next())
    function point(x: number, z: number) {
        return lattice[((x + n) % n) + ((z + n) % n) * n] ?? 0
    }
    function smooth(x: number, z: number, k: number) {
        const u = Math.floor(x / k) * k
        const v = Math.floor(z / k) * k
        const a = (x - u) / k
        const b = (z - v) / k
        const f = a * a * (3 - 2 * a)
        const g = b * b * (3 - 2 * b)
        return (
            ((1 - f) * point(u, v) + f * point(u + k, v)) * (1 - g) +
            ((1 - f) * point(u, v + k) + f * point(u + k, v + k)) * g
        )
    }
    for (let i = 0; i < n * n; i++) {
        const x = i % n
        const z = Math.floor(i / n)
        let first = 1000
        let second = 1000
        for (let a = -1; a <= 1; a++) {
            for (let b = -1; b <= 1; b++) {
                const u = Math.floor(x / 16) * 16 + a * 16
                const v = Math.floor(z / 16) * 16 + b * 16
                const dx = u + point(u, v) * 16 - x
                const dz = v + point(u + 1, v) * 16 - z
                const d = dx * dx + dz * dz
                second = Math.min(second, Math.max(d, first))
                first = Math.min(first, d)
            }
        }
        data[4 * i] =
            255 * (0.5 * smooth(x, z, 32) + 0.26 * smooth(x, z, 16) + 0.16 * smooth(x, z, 8) + 0.08 * smooth(x, z, 4))
        data[4 * i + 1] = Math.min(255, 38 * (Math.sqrt(second) - Math.sqrt(first)))
        data[4 * i + 2] = rng.int(256)
        data[4 * i + 3] = 255 * smooth(x, z, 16)
    }
    const noise = new DataTexture(data, n, n)
    noise.name = 'dry-flag-grain'
    noise.wrapS = noise.wrapT = RepeatWrapping
    noise.magFilter = noise.minFilter = LinearFilter
    noise.needsUpdate = true
    return noise
}

const vertexShader = `
attribute vec4 state;
attribute vec4 slope;
attribute vec2 current;
attribute float reach;
varying float peak;
varying vec4 land;
varying vec2 drift;
varying vec4 sea;
varying vec2 p;
void main(){
    p = position.xz;
    peak=reach;
    land=slope;
    drift=current;
    sea=state;
    gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
}`

// One opaque surface with a depth-dependent mix at the waterline, including sand visible
// through the shallows. The palette is authored in display space, like the sky above it.
const fragmentShader = `
uniform sampler2D grain;
uniform vec2 size;
uniform float time, aim, phase, end;
uniform vec3 brush;
uniform float warning, travel;
varying float peak;
varying vec4 land;
varying vec2 drift;
varying vec4 sea;
varying vec2 p;
float sat(float a){return clamp(a,0.,1.);}
float bell(float a){return exp(-a*a);}
float spot(vec2 q,vec2 r){
    vec2 v=q/r;
    return 1.-smoothstep(.54,1.2,dot(v,v));
}
float tower(vec2 center, float h, float r){
    vec2 v=p-center;
    vec2 dir=vec2(1.02,.71);
    float t=clamp(dot(v,dir)/dot(dir,dir),0.,h);
    return 1.-smoothstep(r-.42,r+.48+.07*t,length(v-dir*t));
}
void main(){
    vec2 screen=gl_FragCoord.xy/size;
    float y=1.-screen.y;
    float distant=1.-smoothstep(.205,.43,y);
    float dx=screen.x-.276;
    float t=time;
    vec4 fine=texture2D(grain,p*.119);
    vec4 dune=texture2D(grain,p*.025);
    vec4 sandNoise=texture2D(grain,p*.41);
    float depth=sea.x;
    float damp=sat(sea.y+max(0.,depth));
    float high=land.z;
    float edge=(fine.r-.5)*.086+(dune.r-.5)*.14;
    float water=smoothstep(.003,.035,depth+.6*edge*sat(depth*24.));
    float graininess=(fine.b+sandNoise.b-1.)*.086;
    float grains=graininess+.09*(dune.r-.5)+.052*(fine.r-.5);
    grains+=smoothstep(.81,.92,sandNoise.a)*.08;
    float slope=.79*land.x+.8*land.y;
    vec3 color=mix(vec3(.95,.657,.39),vec3(1.,.845,.57),sat(.47+.46*dune.r+high*.19));
    vec3 wetSand=mix(vec3(.69,.394,.303),vec3(.94,.63,.42),dune.r);
    wetSand=mix(wetSand,vec3(1.,.734,.637),.36*sat(1.2-abs(slope)*3.));
    float loose=smoothstep(.06,.98,land.w+.27*(fine.r-.5));
    color+=vec3(.076,.112,.125)*(loose-.32);
    color=mix(color,wetSand,damp*.94);
    float pat=sea.w*sat(1.-abs(slope)*.44);
    color=mix(color,vec3(.85,.56,.38),pat*.52);
    color+=vec3(.34,.38,.28)*clamp(slope,-.88,.65)+vec3(.10,.13,.12)*clamp(high,-.86,.46);
    color+=smoothstep(.45,.77,high)*vec3(-.025,-.08,-.12);
    color+=grains*(1.-.6*pat)+pat*vec3(.016,.036,.046);
    color-=vec3(.032,.069,.065)*smoothstep(.26,1.1,abs(screen.x-.46)*1.7+y*.3);
    color-=vec3(.066,.12,.08)*sat(-high);
    color=max(color,vec3(.35,.151,.133)+grains);
    color-=.053*smoothstep(.65,.96,y);
    color+=damp*bell((dx+edge*.55)*9.)*vec3(.38,.39,.22);
    float shade=0.;
    if(length(p)<14.){
        shade=max(tower(vec2(0.,-.45),5.4,1.61),tower(vec2(2.5,2.55),3.,1.22));
        shade=max(shade,tower(vec2(3.27,-1.4),3.22,1.16));
        shade=max(shade,tower(vec2(-3.3,1.43),2.81,1.25));
        shade=max(shade,spot(p-vec2(1.1,1.5),vec2(5.7,4.2)));
        shade+=.59*spot(p,vec2(5.1,4.1));
        shade*=1.-smoothstep(.0,.73,end);
        color*=1.-vec3(.32,.42,.36)*shade;
    }

    if(water>0.||sea.z>0.||end>0.){
        float cycle=fract(t*.83);
        vec2 q=p+vec2(0.,-1.34*t)-drift*.85;
        vec4 roll=texture2D(grain,q*vec2(.034,.115)+vec2(.023*t,0.));
        vec4 chop=texture2D(grain,p*vec2(.089,.24)-vec2(.02*t,.094*t)+roll.r*.083);
        float rip=(roll.r-.5)*.68+(chop.r-.5)*.32;
        float light=bell((dx+rip*.28)/(.054+.125*abs(y-.205)));
        float ripple=0.;
        if(end>0.){
            float r=length(p-vec2(2.1,1.3))+rip;
            float wave=fract(.16*r-.43*time);
            ripple=bell((wave-.5)*19.)*bell(r*.11)*end;
            light+=.35*end*bell(dx*3.);
        }
        vec3 shallow=vec3(.28,.825,.767);
        vec3 deep=vec3(.069,.413,.569);
        float blue=sat(depth*.71+distant*.65);
        vec3 ocean=mix(shallow,deep,blue)+vec3(.06,.16,.18)*(dune.a-.5);
        ocean+=vec3(.24,.42,.45)*rip;
        ocean=mix(ocean,vec3(.996,.65,.54),.56*distant*distant);
        ocean=mix(ocean,vec3(1.,.784,.52),light*(.46+distant*.33));
        float spark=smoothstep(.16,.22,rip+chop.a*.085);
        ocean+=vec3(1.,.912,.68)*spark*(.27+light*1.1);
        ocean+=vec3(.19,.12,.07)*light;
        ocean+=vec3(.38,.38,.27)*smoothstep(.806,.97,roll.a)*smoothstep(.56,.82,chop.a);
        ocean+=ripple*vec3(.82,.82,.55);
        ocean+=end*vec3(.16,-.035,.023);
        ocean*=1.-.24*shade;
        float clarity=.22+.74*smoothstep(.0,.86,depth);
        color=mix(color,ocean,water*clarity);
        float rim=1.-smoothstep(.02,.176,depth+edge*1.5);
        float lather=max(sea.z,rim*water);
        vec2 bubbles=p*.119+roll.ra*.057+chop.ra*.016-vec2(.006,.012)*t;
        vec4 bubble=texture2D(grain,bubbles-drift*cycle);
        vec4 second=texture2D(grain,bubbles-drift*(cycle-1.));
        bubble=mix(bubble,second,cycle);
        float lace=smoothstep(.05,.43,bubble.g);
        float suds=smoothstep(.45,.79,lather*.49+fine.r*.65+(chop.a-.5)*.36-lace*.27);
        suds*=1.-smoothstep(.39,.98,depth)*.78;
        float line=water*(1.-smoothstep(.008,.093,depth+edge));
        float wake=smoothstep(.02,.72,lather)*suds;
        float mid=sat((y-.205)*13.);
        float lift=(1.-smoothstep(.5,1.,phase))*(1.-end);
        float focus=bell((p.x-aim)*.088);
        float breaker=-37.+7.*focus+phase*9.+sin(p.x*.26)*.87+3.4*rip;
        float crest=bell((p.y-breaker)*(.95-.48*focus))*(.38+roll.a)*lift;
        crest*=.45+focus;
        float curl=bell((p.y-breaker+2.1)*.44)*lift;
        color+=vec3(-.04,.24,.16)*curl;
        float laceLine=max(max(line,wake),crest)*mid;
        color+=vec3(.06,.18,.12)*focus*bell((p.y-breaker+1.9)*.48)*lift;
        color=mix(color,vec3(1.,.986,.87),sat(laceLine*.94));
    }
    // Broken edge of the predicted high-water mark. Keep the ordinary swash solid white.
    if(warning>0. && y>.32 && abs(p.x)<39.){
        float gap=mix(peak,-19.,travel)-p.y+.24*(fine.r-.5);
        float fleck=smoothstep(.09,.18,fract(.43*p.x+.04*sin(2.4*p.y)+.18*time));
        float w=.92-.33*travel;
        float wash=(1.-smoothstep(.0,3.,gap))*step(0.,gap);
        float mark=1.-smoothstep(.035,.145,abs(gap)*w);
        float halo=1.-smoothstep(.01,.39,abs(gap)*w);
        color=mix(color,vec3(.018,.57,.66),(.32*wash+.63*halo)*warning);
        color=mix(color,vec3(.94,1.,.91),fleck*mark*warning);
    }
    if(brush.z>1.){
        vec2 a=p-vec2(-12.,-11.);
        float f=clamp(dot(a,vec2(8.,2.))/68.,0.,(brush.x+12.)/8.);
        float dist=length(a-vec2(8.,2.)*f);
        float strength=sat((brush.z-1.)*1.8);
        color=mix(color,vec3(.62,.32,.19),strength*(1.-smoothstep(.05,.94,dist))*.46);
        color+=.16*strength*bell((dist-.95)*6.);
    }
    float ring=abs(length(p-brush.xy)-2.13);
    color=mix(color,vec3(1.,.99,.79),min(brush.z,.82)*(1.-smoothstep(.035,.133,ring)));
    gl_FragColor=vec4(color,1.);
}`

export function createShore(scene: Scene) {
    const uniforms = {
        time: { value: 0 },
        aim: { value: 0 },
        phase: { value: 0 },
        end: { value: 0 },
        size: { value: new Vector2() },
        warning: { value: 0 },
        travel: { value: 0 },
        grain: { value: makeNoise() },
        brush: { value: new Vector3() },
    }
    const geo = new BufferGeometry()
    const cols = WIDTH + 2
    const rows = ROWS + 14
    const position = new BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(DynamicDrawUsage)
    const state = new BufferAttribute(new Float32Array(rows * cols * 4), 4).setUsage(DynamicDrawUsage)
    const slope = new BufferAttribute(new Float32Array(rows * cols * 4), 4).setUsage(DynamicDrawUsage)
    const current = new BufferAttribute(new Float32Array(rows * cols * 2), 2).setUsage(DynamicDrawUsage)
    const indices: number[] = []
    for (let r = 0; r < rows; r++) {
        for (let j = 0; j < cols; j++) {
            const i = r * cols + j
            const x = j === 0 ? -250 : j === cols - 1 ? 250 : j - 1 - HALF
            const z = r < 13 ? -OFFSHORE - (13 - r) ** 2 : r === rows - 1 ? 50 : r - 13 - OFFSHORE
            position.setXYZ(i, x, 0, z)
            if (r && j) {
                indices.push(i - cols - 1, i - 1, i - cols, i - 1, i, i - cols)
            }
        }
    }
    const reach = new BufferAttribute(new Float32Array(rows * cols), 1).setUsage(DynamicDrawUsage)
    geo.setAttribute('reach', reach)
    // Interpolate the furthest crossing per column and round one-cell corners.
    const limit = new Float32Array(WIDTH)
    function forecast(peak: Float32Array) {
        for (let x = 0; x < WIDTH; x++) {
            let z = ROWS - 1
            while (z > 0 && (peak[z * WIDTH + x] ?? 0) < 0.12) {
                z--
            }
            const high = peak[z * WIDTH + x] ?? 0
            const low = peak[(z + 1) * WIDTH + x] ?? 0
            limit[x] = z - OFFSHORE + (high - 0.12) / Math.max(0.001, high - low)
        }
        for (let k = 0; k < rows * cols; k++) {
            const x = Math.max(0, Math.min(WIDTH - 1, (k % cols) - 1))
            const here = limit[x] ?? 0
            reach.setX(k, 0.6 * here + 0.2 * ((limit[x - 1] ?? here) + (limit[x + 1] ?? here)))
        }
        reach.needsUpdate = true
    }
    geo.setIndex(indices)
    geo.setAttribute('position', position)
    geo.setAttribute('state', state)
    geo.setAttribute('slope', slope)
    geo.setAttribute('current', current)
    const surface = new Mesh(geo, new ShaderMaterial({ vertexShader, fragmentShader, uniforms }))
    surface.name = 'dry-flag-shore'
    surface.frustumCulled = false
    scene.add(surface)
    function draw(beach: Beach, timeS: number, farewell: number, dirty: boolean) {
        const { sand, bed, packed, water, foam, wet } = beach
        uniforms.time.value = timeS
        if (!dirty) {
            return
        }
        uniforms.end.value = farewell
        uniforms.aim.value = beach.aim
        uniforms.phase.value = Math.min(1, beach.tick / (3.2 * HZ))
        for (let r = 0; r < rows; r++) {
            const row = Math.min(ROWS - 1, Math.max(0, r - 13))
            for (let j = 0; j < cols; j++) {
                const k = r * cols + j
                const i = row * WIDTH + Math.max(0, Math.min(WIDTH - 1, j - 1))
                const h = sand[i] ?? 0
                const d = water[i] ?? 0
                const distant = Math.min(1, Math.max(0, (13 - r) / 3))
                const still = h + d + (LOW - h - d) * distant
                const y = still + (2.6 - still) * farewell
                const depth = (y - h) * (1 - distant) + distant * 1.7
                position.setY(k, y)
                state.setXYZW(k, depth, wet[i] ?? 0, (foam[i] ?? 0) * (1 - farewell), packed[i] ?? 0)
                const left = sand[i - 1] ?? h
                const right = sand[i + 1] ?? h
                const back = sand[i - WIDTH] ?? h
                const front = sand[i + WIDTH] ?? h
                const scale = (0.41 * (1 - distant) * (1 - farewell)) / (0.04 + d)
                current.setXY(k, (beach.east[i] ?? 0) * scale, (beach.south[i] ?? 0) * scale)
                slope.setXYZW(k, (right - left) * 0.5, (front - back) * 0.5, h - (bed[i] ?? h), beach.loose[i] ?? 0)
            }
        }
        position.needsUpdate = true
        state.needsUpdate = true
        slope.needsUpdate = true
        current.needsUpdate = true
    }
    return {
        draw,
        forecast,
        limit,
        travel: uniforms.travel,
        warning: uniforms.warning,
        size: uniforms.size.value,
        brush: uniforms.brush.value,
    }
}
