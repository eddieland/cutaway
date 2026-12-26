import type { Mesh } from './mesh.ts'

const vertexSource = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 color;
layout(location=2) in vec2 code;
layout(location=3) in vec4 place;
layout(location=4) in vec4 clothes;
layout(location=5) in vec4 pose;
uniform vec3 eye, rightDir, upDir, forwardDir, haze;
uniform vec2 focal;
uniform float time, day, sun;
uniform int mode;
out vec3 pigment;

vec3 unpackDye(float value){
    uint c=uint(value);
    return vec3(c>>16,(c>>8)&255u,c&255u)/255.;
}
void main(){
    float hat=mod(pose.w,4.);
    float tool=floor(pose.w/4.);
    vec3 p=pos, c=color/255.;
    float shine=0.;
    float part=code.x;
    float dye=code.y;
    if(part==10. && mode==0){
        gl_Position=vec4(pos.xy,.99999,1.);
        vec3 sky=mix(vec3(.025,.03,.075),vec3(.44,.51,.56),day);
        pigment=mix(haze,sky,clamp(pos.y,0.,1.));
        return;
    }
    if(mode==1){
        if(dye==1.) c*=unpackDye(clothes.x);
        if(dye==2.) c*=unpackDye(clothes.y);
        if(dye==3.) c*=unpackDye(clothes.z);
        if(dye==4.) c*=unpackDye(clothes.w);
        if(dye>=9. && tool!=dye-8.) p=vec3(.28,.78,.091);
        if(part>0. && part<=4.){
            bool leg=part<3.;
            float a=part==1.?pose.x:part==2.?-pose.x:part==3.?pose.y:pose.z;
            float y=leg?.848:1.427;
            p.y-=y;
            p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;
            p.y+=y;
        }
        if(part==5.){
            p.x+=.22*sin(time*2.+place.x)*(1.54-p.y);
        }
        if(part==6.){
            p.x=p.x*(1.+abs(sun)*.75)+sun*.56;
        }else{
            float a=place.w;
            p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
            p.y+=abs(pose.x)*.055;
        }
        p+=place.xyz;
    }else{
        if(mode==2){
            float a=place.w;
            if(part!=6.){
                p*=clothes.x;
                p.xy=mat2(cos(clothes.y),-sin(clothes.y),sin(clothes.y),cos(clothes.y))*p.xy;
                p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
            }else{
                p.x+=sun*1.35;
                p.x*=1.+abs(sun)*.5;
            }
            p+=place.xyz;
            c*=clothes.z;
        }
        if(part==1.) shine=1.;
        if(part==2.) p.x+=.14*sin(3.*time+p.x*2.+p.y)*dye;
        if(part==3.) p.x+=mod(time*.38,230.);
        if(part==4.) c+=.047*sin(p.z*4.+p.x*3.+time*2.);
        if(part==8. || part==9.) p.z+=(part==8.?1.:-1.)*.86*sin(time*1.4);
        if(part==7.) p.x+=sun*dye;
    }
    vec3 v=p-eye;
    float z=dot(v,forwardDir);
    gl_Position=vec4(dot(v,rightDir)*focal.x,dot(v,upDir)*focal.y,z*1.0005-.16,z);
    float grey=dot(c,vec3(.32,.56,.12));
    if(shine<.5 && (mode==1 || part!=4.)){
        float tint=mode==1?(hat>2.5||part==5.?1.:.79):.72;
        c=mix(vec3(grey),c,tint)*(.31+.57*tint);
        c*=vec3(1.025,.977,.887);
    }
    vec3 lit=c*mix(vec3(.39,.45,.69),vec3(1.),day);
    if(shine>0.&&day<.95) lit=mix(vec3(1.,.72,.2),c,day);
    float fog=smoothstep(24.,120.,z)*.97;
    if(mode==0 && part==3.) lit=mix(haze,vec3(.907,.887,.825),day*clamp(c.r,.18,1.));
    pigment=mix(lit,haze,fog);
}`
const fragmentSource = `#version 300 es
precision mediump float;
in vec3 pigment;
out vec4 pixel;
void main(){pixel=vec4(pigment,1.);}`

export class View {
    x = 0
    y = 0
    z = 0
    co = 1
    si = 0
    cp = 1
    sp = 0
    width = 0
    height = 0
    f = 0
    sx = 0
    sy = 0
    depth = 0
    orbit(x: number, y: number, z: number, yaw: number, pitch: number, r: number) {
        this.co = Math.cos(yaw)
        this.si = Math.sin(yaw)
        this.cp = Math.cos(pitch)
        this.sp = Math.sin(pitch)
        this.x = x - this.si * this.cp * r
        this.y = y + this.sp * r
        this.z = z + this.co * this.cp * r
    }
    visible(x: number, y: number, z: number, r: number) {
        const dx = x - this.x
        const dz = z - this.z
        const dy = y - this.y
        const along = dx * this.si - dz * this.co
        const depth = along * this.cp - dy * this.sp
        return (
            depth + r > 0 &&
            Math.abs(dx * this.co + dz * this.si) < ((depth + r) * 0.5 * this.width) / this.f + r &&
            Math.abs(dy * this.cp + along * this.sp) < ((depth + r) * 0.5 * this.height) / this.f + r
        )
    }
    obstructs(x: number, z: number, r: number, depth: number) {
        const along = (x - this.x) * this.si - (z - this.z) * this.co
        return (
            along > -r && along < depth * this.cp - 0.9 && Math.abs((x - this.x) * this.co + (z - this.z) * this.si) < r
        )
    }
    project(x: number, y: number, z: number) {
        const dx = x - this.x
        const dy = y - this.y
        const dz = z - this.z
        const along = dx * this.si - dz * this.co
        this.depth = along * this.cp - dy * this.sp
        this.sx = this.width * 0.5 + ((dx * this.co + dz * this.si) * this.f) / this.depth
        this.sy = this.height * 0.5 - ((dy * this.cp + along * this.sp) * this.f) / this.depth
        return (
            this.depth > 0.1 &&
            this.sx > -80 &&
            this.sy > -80 &&
            this.sx < this.width + 80 &&
            this.sy < this.height + 80
        )
    }
}
export interface Batch {
    vao: WebGLVertexArrayObject | null
    count: number
    buffer: WebGLBuffer | null
    data: Float32Array
    size: number
}

export function renderer(canvas: HTMLCanvasElement, view: View) {
    const context = canvas.getContext('webgl2', { antialias: false, alpha: false })
    if (!context) {
        throw new Error('Brasswake needs WebGL 2.')
    }
    const gl = context
    const program = gl.createProgram()
    function compile(type: number, source: string) {
        const shader = gl.createShader(type)
        if (!shader) {
            throw new Error('Shader unavailable')
        }
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
            throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed')
        }
        gl.attachShader(program, shader)
    }
    compile(gl.VERTEX_SHADER, vertexSource)
    compile(gl.FRAGMENT_SHADER, fragmentSource)
    gl.linkProgram(program)
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
        throw new Error('Could not link shaders')
    }
    gl.useProgram(program)
    gl.enable(gl.DEPTH_TEST)
    const u = (s: string) => gl.getUniformLocation(program, s)
    const eye = u('eye')
    const right = u('rightDir')
    const up = u('upDir')
    const forward = u('forwardDir')
    const focal = u('focal')
    const clock = u('time')
    const mode = u('mode')
    const day = u('day')
    const sun = u('sun')
    const haze = u('haze')
    const counts = { triangles: 0, calls: 0 }
    function begin(time: number, light: number, shadow: number) {
        gl.viewport(0, 0, canvas.width, canvas.height)
        const r = 0.065 + 0.643 * light
        const g = 0.071 + 0.621 * light
        const b = 0.104 + 0.534 * light
        gl.clearColor(r, g, b, 1)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        gl.uniform3f(haze, r, g, b)
        gl.uniform1f(clock, time)
        gl.uniform1f(day, light)
        gl.uniform1f(sun, shadow)
        gl.uniform3f(eye, view.x, view.y, view.z)
        gl.uniform3f(right, view.co, 0, view.si)
        gl.uniform3f(up, view.si * view.sp, view.cp, -view.co * view.sp)
        gl.uniform3f(forward, view.si * view.cp, -view.sp, -view.co * view.cp)
        gl.uniform2f(focal, (2 * view.f) / view.width, (2 * view.f) / view.height)
        counts.triangles = 0
        counts.calls = 0
    }
    function attr(index: number, n: number, stride: number, offset: number) {
        gl.enableVertexAttribArray(index)
        gl.vertexAttribPointer(index, n, gl.FLOAT, false, stride * 4, offset * 4)
    }
    function upload(mesh: Mesh, instances = 0): Batch {
        const vao = gl.createVertexArray()
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW)
        attr(0, 3, 8, 0)
        attr(1, 3, 8, 3)
        attr(2, 2, 8, 6)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW)
        const buffer = gl.createBuffer()
        const data = new Float32Array(instances * 12)
        if (instances) {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
            for (let i = 0; i < 3; i++) {
                attr(i + 3, 4, 12, i * 4)
                gl.vertexAttribDivisor(i + 3, 1)
            }
        }
        return { vao, count: mesh.indices.length, buffer, data, size: 0 }
    }
    function draw(batch: Batch, kind = 0) {
        const n = kind === 0 ? 1 : batch.size
        if (n === 0) {
            return
        }
        gl.bindVertexArray(batch.vao)
        if (kind) {
            gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer)
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data, 0, n * 12)
        }
        gl.uniform1i(mode, kind)
        gl.drawElementsInstanced(gl.TRIANGLES, batch.count, gl.UNSIGNED_INT, 0, n)
        counts.triangles += (batch.count * n) / 3
        counts.calls++
        batch.size = 0
    }
    // Reorder triangle indices once. Coalesce adjacent visible sectors into a single draw without
    // copying or rebuilding the vertex buffer when the camera moves.
    function landscape(mesh: Mesh) {
        const bins = Array.from({ length: 82 }, () => ({ x: 0, z: 0, start: 0, count: 0, faces: [] as number[] }))
        const { indices, vertices } = mesh
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i] ?? 0
            const x = Math.floor(((vertices[a * 8] ?? 0) + 72) / 16)
            const z = Math.floor(((vertices[a * 8 + 2] ?? 0) + 72) / 16)
            const sky = vertices[a * 8 + 6] === 3 || vertices[a * 8 + 6] === 10
            const bin = bins[x < 0 || x >= 9 || z < 0 || z >= 9 || sky ? 81 : z * 9 + x]
            if (bin) {
                bin.x = x * 16 - 64
                bin.z = z * 16 - 64
                bin.faces.push(a, indices[i + 1] ?? 0, indices[i + 2] ?? 0)
            }
        }
        indices.length = 0
        for (const bin of bins) {
            bin.start = indices.length
            bin.count = bin.faces.length
            for (const n of bin.faces) {
                indices.push(n)
            }
            bin.faces.length = 0
        }
        const batch = upload(mesh)
        vertices.length = 0
        indices.length = 0
        return () => {
            gl.bindVertexArray(batch.vao)
            gl.uniform1i(mode, 0)
            let count = 0
            let start = 0
            for (let i = 0; i < bins.length; i++) {
                const b = bins[i]
                if (!b) {
                    continue
                }
                const r = Math.abs(b.z) > 45 ? 31 : 18
                if (i === 81 || view.visible(b.x, 5, b.z, r)) {
                    if (count === 0) {
                        start = b.start
                    }
                    count += b.count
                } else if (count === 0) {
                    continue
                } else {
                    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start * 4)
                    counts.calls++
                    counts.triangles += count / 3
                    count = 0
                }
            }
            if (count) {
                gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start * 4)
                counts.calls++
                counts.triangles += count / 3
            }
        }
    }
    return { begin, upload, draw, counts, landscape }
}
