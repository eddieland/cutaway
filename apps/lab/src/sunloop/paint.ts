import {
    Matrix4,
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    CylinderGeometry,
    IcosahedronGeometry,
    Mesh,
    SphereGeometry,
    TorusGeometry,
    Vector3,
} from 'three'
import type { Material, Object3D } from 'three'

export const cream = 0xfff4d5
export const red = 0xff552a
export const gold = 0xffbd27
export const ink = 0x123755
export function hash(i: number) {
    const v = Math.sin(i * 51.738 + 74.2) * 2931.877
    return v - Math.floor(v)
}
export function add(parent: Object3D, name: string, geometry: BufferGeometry, material: Material) {
    const mesh = new Mesh(geometry, material)
    mesh.name = `sunloop-${name}`
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
}

// Bake small, differently colored shapes into one indexed mesh per moving part.
export class Paint {
    readonly positions: number[] = []
    readonly pigment: number[] = []
    readonly indices: number[] = []
    vertex(x: number, y: number, z: number, color: number, light = 1) {
        this.positions.push(x, y, z)
        this.pigment.push(
            ((color >> 16) * light) / 255,
            (((color >> 8) & 255) * light) / 255,
            ((color & 255) * light) / 255,
        )
    }
    tri(
        c: number,
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        cx: number,
        cy: number,
        cz: number,
    ) {
        const i = this.positions.length / 3
        this.vertex(ax, ay, az, c)
        this.vertex(bx, by, bz, c)
        this.vertex(cx, cy, cz, c)
        this.indices.push(i, i + 1, i + 2)
    }
    shape(g: BufferGeometry, c: number, x: number, y: number, z: number) {
        const p = g.getAttribute('position')
        const offset = this.positions.length / 3
        for (let i = 0; i < p.count; i++) {
            this.vertex(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z, c)
            if (!g.index) {
                this.indices.push(i + offset)
            }
        }
        if (g.index) {
            for (let i = 0; i < g.index.count; i++) {
                this.indices.push(g.index.getX(i) + offset)
            }
        }
        g.dispose()
    }
    box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
        this.shape(new BoxGeometry(w, h, d).rotateZ(r), c, x, y, z)
    }
    rock(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
        this.shape(new IcosahedronGeometry(1, 0).rotateY(x).scale(w, h, d), c, x, y, z)
    }
    ball(c: number, x: number, y: number, z: number, w: number, h = w, d = w) {
        this.shape(new SphereGeometry(1, 9, 6).scale(w, h, d), c, x, y, z)
    }
    drum(c: number, x: number, y: number, z: number, top: number, base: number, h: number) {
        this.shape(new CylinderGeometry(top, base, h, 12), c, x, y, z)
    }
    rod(c: number, x: number, y: number, z: number, a: number, b: number, d: number, r: number) {
        const dir = new Vector3(a - x, b - y, d - z)
        const g = new CylinderGeometry(r, r, dir.length(), 6)
        const axis = new Vector3(0, 1, 0)
        const angle = dir.angleTo(axis)
        if (angle > 0 && angle < Math.PI) {
            g.applyMatrix4(new Matrix4().makeRotationAxis(axis.cross(dir).normalize(), angle))
        }
        this.shape(g, c, (a + x) / 2, (b + y) / 2, (d + z) / 2)
    }
    ring(c: number, r: number, tube: number) {
        this.shape(new TorusGeometry(r, tube, 9, 64), c, 0, 0, 0)
    }
    geometry() {
        const geo = new BufferGeometry()
        geo.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
        geo.setAttribute('pigment', new BufferAttribute(new Float32Array(this.pigment), 3))
        geo.setIndex(this.indices)
        geo.computeVertexNormals()
        return geo
    }
}
