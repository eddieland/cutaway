import {
    BufferAttribute,
    DoubleSide,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    Mesh,
    ShaderMaterial,
} from 'three'
import type { Scene, BufferGeometry } from 'three'

export type Point = [number, number, number]

/** The palette is painted directly in display space, including the shading of each facet. */
export const BODY = 1
export const LIGHT = 2
export const CLOTH = 3
export const FLAME = 4
export const WIND = 5
export const MARK = 6
export const BLADE = 7

export class Paint {
    private readonly xyz: number[] = []
    private readonly ink: number[] = []
    private readonly indices: number[] = []

    vertex([x, y, z]: Point, color: number, kind = 0): number {
        this.xyz.push(x, y, z)
        this.ink.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, kind)
        return this.xyz.length / 3 - 1
    }
    tri(color: number, a: Point, b: Point, c: Point, kind = 0): void {
        this.indices.push(this.vertex(a, color, kind), this.vertex(b, color, kind), this.vertex(c, color, kind))
    }
    quad(color: number, a: Point, b: Point, c: Point, d: Point, kind = 0): void {
        const i = this.vertex(a, color, kind)
        this.vertex(b, color, kind)
        this.vertex(c, color, kind)
        this.vertex(d, color, kind)
        this.face(i, i + 1, i + 2, i + 3)
    }
    private face(a: number, b: number, c: number, d: number): void {
        this.indices.push(a, b, c, a, c, d)
    }

    box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, top = color, kind = 0): void {
        const l = x - w / 2
        const r = x + w / 2
        const b = y - h / 2
        const t = y + h / 2
        const f = z - d / 2
        const k = z + d / 2
        const i = this.vertex([l, b, k], color, kind)
        this.vertex([r, b, k], color, kind)
        this.vertex([r, t, k], color, kind)
        this.vertex([l, t, k], color, kind)
        this.vertex([l, b, f], color, kind)
        this.vertex([r, b, f], color, kind)
        this.vertex([r, t, f], color, kind)
        this.vertex([l, t, f], color, kind)
        this.face(i, i + 1, i + 2, i + 3)
        this.face(i + 1, i + 2, i + 6, i + 5)
        this.face(i + 4, i + 5, i + 6, i + 7)
        this.face(i, i + 3, i + 7, i + 4)
        this.face(i, i + 1, i + 5, i + 4)
        this.quad(top, [l, t, f], [r, t, f], [r, t, k], [l, t, k], kind)
    }
    finish(g: BufferGeometry): void {
        g.setAttribute('position', new BufferAttribute(new Float32Array(this.xyz), 3))
        g.setAttribute('ink', new BufferAttribute(new Float32Array(this.ink), 4))
        g.setIndex(this.indices)
    }
}

export function add(scene: Scene, name: string, geometry: BufferGeometry, material: ShaderMaterial): Mesh {
    const mesh = new Mesh(geometry, material)
    mesh.name = `thousand-${name}`
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
}

// Haze grows faster toward the setting sun. Most of it can be done per vertex.
export const atmosphere = `
    vec3 haze(vec3 rgb, vec3 p) {
        vec3 v = p - cameraPosition;
        float dist = length(v);
        float facing = max(0., dot(normalize(v),vec3(.348,.115,-.93)));
        float gold = pow(facing,14.);
        vec3 mist = mix(vec3(.87,.53,.66),vec3(1.,.78,.57),gold);
        return mix(rgb, mist, 1.-exp(-dist*(.0024+.001*gold)));
    }
`
export const time = { value: 0 }
const paintVertex = `
    attribute vec4 ink;
    attribute vec4 origin;
    attribute vec4 pose;
    attribute vec3 tint;
    uniform float seconds;
    varying vec3 vColor;
    ${atmosphere}
    void main(){
        vec3 p=position;
        vec3 c=ink.rgb;
        if(ink.w==1.) c*=tint;
        if(ink.w==2.) c+=pose.z*vec3(.39,.32,.18);
        if(ink.w==3.||ink.w==6.) {
            if(ink.w==3.) c*=tint;
            p.z+=sin(seconds*7.+p.x*2.7+origin.z)*.17*abs(p.x);
        }
        if(ink.w==4.) {
            p.z=2.12+(p.z-2.12)*pose.z;
            p.y=.29+(p.y-.29)*pose.z;
        }
        if(ink.w==5.) p.y+=.15*sin(origin.z+seconds*4.+p.z*1.4);
        if(ink.w==7.){
            float t=seconds*.73+origin.z;
            p.xy=mat2(cos(t),sin(t),-sin(t),cos(t)) * p.xy;
            p.y+=26.;
        }
        p*=pose.y;
        p.y+=p.x*pose.w;
        float si=sin(origin.w), co=cos(origin.w);
        p.xz=mat2(co,si,-si,co)*p.xz;
        p.y-=dot(p.xz,vec2(-si,co))*pose.x;
        p+=origin.xyz;
        vColor=haze(c,p);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p-cameraPosition),1.);
    }
`
const paintFragment = `
    varying vec3 vColor;
    uniform float alpha;
    void main(){ gl_FragColor=vec4(vColor,alpha); }
`

/** A batch is one silhouette, painted any number of ways. Only visible poses cross the bus. */
export class Batch {
    private readonly geometry = new InstancedBufferGeometry()
    private readonly origin: InstancedBufferAttribute
    private readonly pose: InstancedBufferAttribute
    private readonly tint: InstancedBufferAttribute
    private readonly mesh: Mesh
    private count = 0

    constructor(scene: Scene, name: string, art: Paint, capacity: number, alpha = 1) {
        art.finish(this.geometry)
        this.origin = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
        this.pose = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
        this.tint = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
        this.geometry.setAttribute('origin', this.origin)
        this.geometry.setAttribute('pose', this.pose)
        this.geometry.setAttribute('tint', this.tint)
        this.mesh = add(
            scene,
            name,
            this.geometry,
            new ShaderMaterial({
                uniforms: { seconds: time, alpha: { value: alpha } },
                transparent: alpha < 1,
                depthWrite: alpha === 1,
                forceSinglePass: true,
                vertexShader: paintVertex,
                fragmentShader: paintFragment,
                side: DoubleSide,
            }),
        )
    }

    put(
        x: number,
        y: number,
        z: number,
        yaw: number,
        slope: number,
        color = 0xffffff,
        scale = 1,
        light = 0,
        roll = 0,
    ): void {
        const i = this.count++
        this.origin.setXYZW(i, x, y, z, yaw)
        this.pose.setXYZW(i, slope, scale, light, roll)
        this.tint.setXYZ(i, (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255)
    }

    draw(): void {
        this.mesh.visible = this.count > 0
        this.geometry.instanceCount = this.count
        if (this.count) {
            this.origin.needsUpdate = true
            this.pose.needsUpdate = true
            this.tint.needsUpdate = true
        }
        this.count = 0
    }
}
