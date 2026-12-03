/**
 * The raw side's shaders, in WGSL: the language WebGPU itself reads. three writes code like this from its node
 * graphs; here it is by hand, a port of `lit()` and `fogged()` in `gfx/stage.tsl.ts` and of the instance lookup in
 * `gfx/instances.tsl.ts`, line for line, so that the two halves of the screen come out the same.
 */

/** Floats in the frame's uniform buffer: the `Frame` struct below. */
export const FRAME_FLOATS = 56

export const SHADER = `
struct Frame {
    viewProjection: mat4x4f,
    // xyz, and the simulation's time in w.
    camera: vec4f,
    // Fog: near, far, and the radius at which the diorama fades out.
    fog: vec4f,
    keyDirection: vec4f,
    keyColor: vec4f,
    skyColor: vec4f,
    groundColor: vec4f,
    stageColor: vec4f,
    // The Lens: centre x, centre y and radius in pixels, then which shape is on (circle, wipe, full).
    lensCircle: vec4f,
    lensMode: vec4f,
    // The ground quad: its colour, and half its side in w.
    ground: vec4f,
}

struct Instance {
    // x, y, z, scale
    place: vec4f,
    // yaw, sway, kind, unused
    more: vec4f,
}

struct Draw {
    firstSlot: u32,
    id: u32,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;
@group(0) @binding(2) var<storage, read> slots: array<u32>;
@group(0) @binding(3) var paletteSampler: sampler;
@group(0) @binding(4) var palette: texture_2d<f32>;
@group(1) @binding(0) var<uniform> draw: Draw;

struct Varyings {
    @builtin(position) clip: vec4f,
    @location(0) world: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @location(3) @interpolate(flat) drawId: u32,
}

fn rotateY(v: vec3f, yaw: f32) -> vec3f {
    let c = cos(yaw);
    let s = sin(yaw);
    return vec3f(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}

// The stage's light rig: a warm key light and a fill that runs from ground colour to sky colour.
fn lit(albedo: vec3f, normal: vec3f) -> vec3f {
    let n = normalize(normal);
    let key = max(dot(n, frame.keyDirection.xyz), 0.0);
    let fill = mix(frame.groundColor.rgb, frame.skyColor.rgb, n.y * 0.5 + 0.5);
    return albedo * (frame.keyColor.rgb * key * 1.25 + fill);
}

fn fogged(color: vec3f, world: vec3f) -> vec3f {
    let byDistance = smoothstep(frame.fog.x, frame.fog.y, length(world - frame.camera.xyz));
    let byEdge = smoothstep(frame.fog.z * 0.82, frame.fog.z, length(world.xz));
    return mix(color, frame.stageColor.rgb, max(byDistance, byEdge));
}

fn lensMask(pixel: vec2f) -> f32 {
    let circle = 1.0 - step(frame.lensCircle.z, length(pixel - frame.lensCircle.xy));
    let wipe = step(pixel.x, frame.lensCircle.x);
    return max(max(circle * frame.lensMode.x, wipe * frame.lensMode.y), frame.lensMode.z);
}

// A colour for a whole number, so that neighbouring draws do not look alike.
fn hue(id: u32) -> vec3f {
    let h = fract(f32(id) * 0.61803398875);
    return clamp(abs(fract(vec3f(h, h + 0.6666667, h + 0.3333333)) * 6.0 - 3.0) - 1.0, vec3f(0.0), vec3f(1.0));
}

@vertex
fn townVertex(
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) uv: vec2f,
    @builtin(instance_index) instance: u32,
) -> Varyings {
    // The draw's Nth instance is whatever object the slot list names at the draw's Nth place: culling is a
    // shorter list.
    let id = slots[draw.firstSlot + instance] & 0xffffffu;
    let object = instances[id];
    // Sway: taller vertices lean further, each object on its own phase.
    let phase = object.place.x * 3.1 + object.place.z * 1.7;
    let lean = sin(frame.camera.w * 1.9 + phase) * object.more.y * position.y;
    let local = position + vec3f(lean, 0.0, lean * 0.6);
    let world = rotateY(local * object.place.w, object.more.x) + object.place.xyz;
    var out: Varyings;
    out.clip = frame.viewProjection * vec4f(world, 1.0);
    out.world = world;
    out.normal = rotateY(normal, object.more.x);
    out.uv = uv;
    out.drawId = draw.id;
    return out;
}

@fragment
fn townFragment(in: Varyings) -> @location(0) vec4f {
    let albedo = textureSample(palette, paletteSampler, in.uv).rgb;
    let shaded = lit(albedo, in.normal);
    // Under the Lens every draw call has its own colour.
    let tinted = mix(shaded, hue(in.drawId) * (shaded + 0.25), 0.75);
    return vec4f(fogged(mix(shaded, tinted, lensMask(in.clip.xy)), in.world), 1.0);
}

@vertex
fn groundVertex(@builtin(vertex_index) index: u32) -> Varyings {
    // Two triangles, made from the vertex's number: no vertex buffer at all.
    let corners = array<vec2f, 6>(
        vec2f(-1.0, -1.0), vec2f(-1.0, 1.0), vec2f(1.0, 1.0),
        vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(1.0, -1.0),
    );
    let corner = corners[index] * frame.ground.w;
    let world = vec3f(corner.x, 0.0, corner.y);
    var out: Varyings;
    out.clip = frame.viewProjection * vec4f(world, 1.0);
    out.world = world;
    out.normal = vec3f(0.0, 1.0, 0.0);
    out.uv = vec2f(0.0);
    out.drawId = 0u;
    return out;
}

@fragment
fn groundFragment(in: Varyings) -> @location(0) vec4f {
    let shaded = lit(frame.ground.rgb, in.normal);
    let dimmed = mix(shaded, shaded * 0.45, lensMask(in.clip.xy));
    return vec4f(fogged(dimmed, in.world), 1.0);
}
`
