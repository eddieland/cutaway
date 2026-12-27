import type { Material, Texture, WebGLProgramParametersWithUniforms } from 'three'
import { Color, DoubleSide, FrontSide, MeshDepthMaterial, MeshLambertMaterial, Vector2, Vector3, Vector4 } from 'three'

import type { DressOptions } from '../look/look.ts'
import { dress } from '../look/look.ts'
import { MASK, SITE } from './terrain.ts'

const tint = (): { value: Color } => ({ value: new Color(1, 1, 1) })
const spots = (count: number): Vector4[] => Array.from({ length: count }, () => new Vector4())

/** Everything the season, the hour and the weather change, shared by every material of one Hollow. */
export function createWorldUniforms(mask: Texture) {
    return {
        uMask: { value: mask },
        uGrassDeep: tint(),
        uGrassLight: tint(),
        uGrassTip: tint(),
        uDirt: tint(),
        uDirtDark: tint(),
        uLeafLow: tint(),
        uLeafHigh: tint(),
        uLeafOther: tint(),
        uBlossom: tint(),
        /** Lamplight, already dimmed by day. */
        uLamp: tint(),
        /** Sky color for puddles and water, as light. */
        uSkyLight: tint(),
        /** What the edge of the world melts into, in screen color. */
        uMist: tint(),
        /** What the dark corners are multiplied by. */
        uDusk: { value: new Color('#8f7296') },
        uNight: { value: 0 },
        uLeaves: { value: 1 },
        uBloom: { value: 0 },
        uLitter: { value: 0 },
        uPetals: { value: 0 },
        uFlowers: { value: new Vector4() },
        uGrassHigh: { value: 1 },
        uIce: { value: 0 },
        uRain: { value: 0 },
        uJar: { value: 0 },
        /** How far the wind has carried things so far, in meters. */
        uBlown: { value: new Vector2() },
        /** Feet: x, z, reach, strength. */
        uFeet: { value: spots(4) },
        /** Rings on water: x, z, age in seconds, strength. */
        uRings: { value: spots(6) },
        uMaskAt: { value: new Vector3(MASK.x, MASK.z, 1 / MASK.sizeM) },
    }
}
export type WorldUniforms = ReturnType<typeof createWorldUniforms>

const WORLD = `
uniform sampler2D uMask;
uniform vec3 uGrassDeep, uGrassLight, uGrassTip, uDirt, uDirtDark, uLeafLow, uLeafHigh, uLeafOther, uBlossom;
uniform vec3 uLamp, uSkyLight, uMist, uDusk, uMaskAt;
uniform vec2 uBlown;
uniform float uNight, uLeaves, uBloom, uLitter, uPetals, uGrassHigh, uIce, uRain, uJar;
uniform vec4 uFlowers, uFeet[4], uRings[6];
vec4 maskAt(vec2 p) { return texture2D(uMask, (p - uMaskAt.xy) * uMaskAt.z); }
vec3 meadow(vec2 p, vec4 m) {
    float a = lookNoise(vec3(p * 0.33, 1.7));
    float b = lookNoise(vec3(p * 1.1, 4.2));
    float t = saturate(a * 1.1 + b * 0.5 - 0.3 - m.a * 0.22);
    vec3 c = mix(uGrassDeep, uGrassLight, t);
    return mix(c, uGrassTip, smoothstep(0.62, 0.95, b * 0.6 + a * 0.45) * 0.4);
}
// Rows of short brush strokes that lean one way: 0 to 1, each stroke its own tone.
float strokes(vec2 p, vec2 freq, float seed) {
    vec2 q = vec2(p.x * 0.90 + p.y * 0.43, p.y * 0.90 - p.x * 0.43) * freq;
    q.y += (lookNoise(vec3(p * 1.1, seed)) - 0.5) * freq.y * 0.42;
    float row = floor(q.y);
    q.x += lookHash(vec3(row, seed, 2.5)) * 7.0;
    vec2 f = fract(q);
    float tone = lookHash(vec3(floor(q.x), row, seed));
    float inside = smoothstep(0.0, 0.22, f.x) * smoothstep(1.0, 0.72, f.x) * smoothstep(0.0, 0.34, f.y)
        * smoothstep(1.0, 0.66, f.y);
    return mix(0.5, tone, inside);
}
// One leaf or petal in a cell, lying any way it likes. x: how much of it is here, y: which one it is.
vec2 litter(vec2 p, float size) {
    vec2 n = floor(p);
    float id = lookHash(vec3(n, 3.5));
    float other = lookHash(vec3(n, 8.5));
    vec2 f = fract(p) - 0.5 - (vec2(id, other) - 0.5) * 0.5;
    float c = cos(id * 40.0), s = sin(id * 40.0);
    vec2 q = vec2(f.x * c - f.y * s, f.x * s + f.y * c);
    float d = length(vec2(q.x, q.y * (1.7 + other)));
    return vec2(smoothstep(size, size * 0.72, d), id);
}
// A leaf in each cell, pointing its own way. x: the leaf, y: its midrib, z: which one it is.
vec3 leafIn(vec2 p) {
    vec2 n = floor(p);
    float id = lookHash(vec3(n, 4.5));
    vec2 f = fract(p) - 0.5 - (vec2(lookHash(vec3(n, 9.5)), lookHash(vec3(n, 14.5))) - 0.5) * 0.3;
    float a = id * 6.28318;
    vec2 q = vec2(f.x * cos(a) - f.y * sin(a), f.x * sin(a) + f.y * cos(a));
    float t = saturate(q.x / 0.92 + 0.5);
    float wide = 0.27 * sin(3.1416 * pow(t, 0.8));
    return vec3(step(abs(q.y), wide) * step(abs(q.x), 0.46), smoothstep(0.035, 0.012, abs(q.y)), id);
}
float ringsAt(vec2 p) {
    float sum = 0.0;
    for (int i = 0; i < 6; i++) {
        vec4 r = uRings[i];
        float d = distance(p, r.xy) - r.z * 0.75;
        sum += r.w * (sin(d * 26.0) * exp(-d * d * 30.0)) * saturate(1.0 - r.z / 2.4);
    }
    return sum;
}
`

interface Extra {
    /** Replaces the vertex normal: sets `objectNormal`. */
    normal?: string
    /** Adds to `totalEmissiveRadiance`. */
    glow?: string
    /** Runs last, on `gl_FragColor`, which is in screen color by then. */
    end?: string
    /** Lights the back of a sheet like its front. */
    oneNormal?: boolean
}

/**
 * What stands between the camera and what it looks at. A small plant goes whole, as soon as the spot it grows from is
 * too near: `root` names its attribute, whose w says whether it is one. Anything big dissolves pixel by pixel.
 */
const CLEAR_PARS = 'varying float vWhole;'
const clearWhole = (root: string): string => `
    vWhole = ${root}.w;
    float gone = ${root}.w * step(distance((modelMatrix * vec4(${root}.xyz, 1.0)).xyz, cameraPosition), uClearM);
    transformed = mix(transformed, ${root}.xyz, gone);`
const CLEAR_REST = `
    float melt = (1.0 - vWhole) * smoothstep(uClearM, uClearM * 0.92, length(vViewPosition));
    if (uClearM > 0.0 && melt > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard;`

/** `dress` plus the hooks only the world needs. */
function clothe(
    material: MeshLambertMaterial,
    world: WorldUniforms,
    options: DressOptions,
    extra: Extra,
): MeshLambertMaterial {
    dress(material, {
        ...options,
        uniforms: { ...world, ...options.uniforms },
        vertexPars: `uniform float uSnow, uClearM;\n${WORLD}\n${options.vertexPars ?? ''}`,
        fragmentPars: `${WORLD}\n${options.fragmentPars ?? ''}`,
    })
    const inner = material.onBeforeCompile.bind(material)
    const innerKey = material.customProgramCacheKey.bind(material)
    material.onBeforeCompile = (shader, renderer) => {
        inner(shader, renderer)
        const after = (stage: 'vertexShader' | 'fragmentShader', chunk: string, code: string | undefined): void => {
            if (code) {
                shader[stage] = shader[stage].replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`)
            }
        }
        after('vertexShader', 'beginnormal_vertex', extra.normal)
        after('fragmentShader', 'emissivemap_fragment', extra.glow)
        after('fragmentShader', 'fog_fragment', extra.end)
        if (extra.oneNormal) {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <normal_fragment_begin>',
                'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
            )
        }
    }
    material.customProgramCacheKey = () => innerKey() + JSON.stringify(extra)
    return material
}

function depthFor(world: WorldUniforms, pars: string, vertex: string): MeshDepthMaterial {
    const material = new MeshDepthMaterial({ side: DoubleSide })
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
        Object.assign(shader.uniforms, world)
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\nuniform float uLeaves, uBloom;\n${pars}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
    }
    material.customProgramCacheKey = () => pars + vertex
    return material
}

/** Everything built or carved: one material that paints wood, stone, straw, plaster and glaze from `aPaint`. */
export function propMaterial(world: WorldUniforms, more: DressOptions = {}): MeshLambertMaterial {
    return clothe(
        new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
        world,
        {
            uniforms: more.uniforms ?? {},
            wrap: 0.42,
            mottle: 0.13,
            mottleScale: 3.4,
            snow: more.snow ?? 1,
            rim: 0.7,
            vertexPars: `
                attribute vec4 aPaint; attribute vec4 aRoot; attribute vec2 aFx; attribute vec2 aLight; ${CLEAR_PARS}
                varying vec4 vPaint; varying vec2 vFx; varying vec2 vLight;
                ${more.vertexPars ?? ''}`,
            vertex: `
                vPaint = aPaint; vFx = aFx; vLight = aLight;
                if (aFx.x > 0.0) {
                    float gust = 0.55 + 0.45 * sin(uTimeS * 0.7 + position.x * 0.4);
                    float beat = sin(uTimeS * (2.6 + aPaint.w * 1.6) + position.x * 2.1 + position.z * 1.7
                        + aPaint.w * 9.0);
                    vec2 push = uWind * (0.10 + 0.09 * beat) * gust;
                    transformed.xz += push * aFx.x;
                    transformed.y += abs(beat) * length(push) * aFx.x * 0.25;
                }
                ${more.vertex ?? ''}
                ${clearWhole('aRoot')}`,
            fragmentPars: `
                ${CLEAR_PARS}
                ${more.fragmentPars ?? ''}
                varying vec4 vPaint; varying vec2 vFx; varying vec2 vLight;
                float propGlow = 0.0;
                vec2 cell(vec2 x) {
                    vec2 n = floor(x), f = fract(x); vec2 best = vec2(8.0);
                    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
                        vec2 g = vec2(float(i), float(j));
                        vec2 o = vec2(lookHash(vec3(n + g, 1.0)), lookHash(vec3(n + g, 7.0)));
                        float d = length(g + o - f);
                        if (d < best.x) { best.y = best.x; best.x = d; } else if (d < best.y) best.y = d;
                    }
                    return best;
                }`,
            fragment: `
                ${CLEAR_REST}
                float kind = floor(vPaint.z + 0.5);
                vec2 q = vPaint.xy;
                float seed = vPaint.w * 61.0;
                float near = saturate(1.5 - length(fwidth(q)) * 24.0);
                if (kind == 1.0) {
                    if (vFx.y > 0.5) {
                        float ring = sin(q.x * 95.0 + lookNoise(vLookLocal * 9.0) * 5.0);
                        diffuseColor.rgb *= 0.9 + 0.14 * ring * near;
                    } else {
                        float grain = lookNoise(vec3(q.x * 1.9, q.y * 36.0, seed));
                        float broad = lookNoise(vec3(q.x * 0.8, q.y * 9.0, seed + 5.0));
                        diffuseColor.rgb *= mix(1.0, 0.70 + 0.5 * grain, near) * (0.82 + 0.36 * broad);
                        float crack = smoothstep(0.76, 0.84,
                            lookNoise(vec3(q.x * 1.3 + 9.0, q.y * 21.0, seed + 3.0)));
                        diffuseColor.rgb *= 1.0 - crack * 0.5 * near;
                    }
                } else if (kind == 2.0) {
                    float vein = abs(lookNoise(vLookLocal * vec3(3.1, 7.0, 3.1) + seed) - 0.5);
                    diffuseColor.rgb *= 0.84 + 0.34 * lookNoise(vLookLocal * 13.0 + seed);
                    diffuseColor.rgb *= 0.86 + 0.28 * lookNoise(vLookLocal * vec3(2.0, 11.0, 2.0) + seed);
                    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.022, 0.0, vein) * near;
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.60, 0.38),
                        smoothstep(0.72, 0.8, lookNoise(vLookLocal * 7.0 + seed * 1.7)) * 0.45);
                } else if (kind == 3.0) {
                    float strand = lookNoise(vec3(q.x * 52.0, q.y * 2.6, seed));
                    float clump = lookNoise(vec3(q.x * 7.0, q.y * 1.3, seed + 2.0));
                    diffuseColor.rgb *= mix(1.0, 0.55 + 0.85 * strand, near) * (0.72 + 0.5 * clump);
                } else if (kind == 4.0) {
                    diffuseColor.rgb *= 0.86 + 0.26 * lookNoise(vLookLocal * 1.7 + seed);
                    float hair = abs(lookNoise(vLookLocal * 2.3 + 7.0) - 0.5);
                    diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.02, 0.0, hair) * near;
                    diffuseColor.rgb *= 0.93 + 0.13 * lookNoise(vLookLocal * vec3(16.0, 7.0, 16.0));
                } else if (kind == 5.0) {
                    // The jar: running teal glaze over warm clay, a net of fine crackle, old breaks mended in gold,
                    // and a face, asleep. q.x is the turn, 0 to 1 with the front at 0.75; q.y the height in meters.
                    float a = q.x * 6.28318;
                    vec2 dir = vec2(cos(a), sin(a));
                    float drip = 0.93 - 0.10 * lookNoise(vec3(dir * 2.2, 3.0))
                        - 0.30 * pow(lookNoise(vec3(dir * 6.0, 8.0)), 2.2) * smoothstep(0.93, 0.3, dir.y * -1.0);
                    float over = smoothstep(drip - 0.010, drip + 0.010, q.y);
                    vec3 clay = vec3(0.56, 0.215, 0.085) * (0.80 + 0.4 * lookNoise(vec3(dir * 1.5, q.y * 34.0)));
                    clay = mix(clay, vec3(0.66, 0.33, 0.15), smoothstep(0.5, 0.8, lookNoise(vec3(dir * 2.0, q.y * 3.0))) * 0.5);
                    vec3 deep = vec3(0.010, 0.17, 0.21), pale = vec3(0.09, 0.47, 0.43);
                    float pool = lookNoise(vec3(dir * 2.4, q.y * 4.0));
                    vec3 glaze = mix(deep, pale, saturate(pool * 1.2 + (q.y - 1.0) * 0.8));
                    glaze = mix(glaze, vec3(0.60, 0.66, 0.40),
                        smoothstep(0.58, 0.85, lookNoise(vec3(dir * 4.4, q.y * 7.0 + 3.0))) * 0.6);
                    float bead = smoothstep(0.045, 0.0, abs(q.y - drip - 0.022));
                    glaze = mix(glaze, deep * 0.65, bead * 0.8);
                    vec2 net = cell(vec2(q.x * 52.0, q.y * 13.0));
                    glaze *= 1.0 - 0.34 * smoothstep(0.10, 0.03, net.y - net.x) * near;
                    clay *= 1.0 - 0.45 * smoothstep(0.06, 0.0, drip - q.y) * (1.0 - over);
                    vec2 mend = cell(vec2(q.x * 6.0 + 0.4, q.y * 1.9 + 0.65) + 0.25 * lookNoise(vLookLocal * 4.0));
                    float gold = smoothstep(0.05, 0.028, mend.y - mend.x)
                        * smoothstep(0.44, 0.52, lookNoise(vLookLocal * 1.35 + 2.0));
                    vec2 face = vec2((q.x - 0.75) * 4.1, q.y - 0.60);
                    vec2 eye = vec2(abs(face.x) - 0.21, face.y - 0.035);
                    gold *= smoothstep(0.36, 0.44, length(face * vec2(0.9, 1.2)));
                    clay = mix(clay, vec3(0.80, 0.23, 0.15),
                        0.6 * smoothstep(0.085, 0.02, length((vec2(abs(face.x) - 0.32, face.y + 0.085)) * vec2(0.8, 1.2))));
                    float lid = smoothstep(0.021, 0.012, abs(eye.y + 0.045 - eye.x * eye.x * 7.0) * (1.0 + abs(eye.x) * 4.0))
                        * smoothstep(0.098, 0.088, abs(eye.x));
                    float lash = 0.0;
                    for (int i = -1; i <= 1; i++) {
                        vec2 l = eye - vec2(float(i) * 0.05, -0.062 + float(i * i) * 0.018);
                        lash = max(lash, smoothstep(0.011, 0.006, abs(l.x - l.y * float(-i) * 0.5)) * step(abs(l.y + 0.012), 0.022));
                    }
                    vec2 smile = vec2(face.x - 0.015, face.y + 0.12);
                    float lips = smoothstep(0.017, 0.010, abs(smile.y - smile.x * smile.x * 6.0)) * smoothstep(0.075, 0.066, abs(smile.x));
                    clay = mix(clay, vec3(0.075, 0.022, 0.035), max(max(lid, lips), lash) * 0.92);
                    diffuseColor.rgb = mix(mix(clay, glaze, over), vec3(0.95, 0.56, 0.13), gold) * diffuseColor.r;
                    propGlow = gold * (0.10 + 0.5 * uNight + 2.4 * uJar) + uJar * 0.25;
                } else if (kind == 7.0) {
                    diffuseColor.rgb *= 0.88 + 0.2 * lookNoise(vec3(q * vec2(9.0, 26.0), seed));
                } else if (kind == 8.0) {
                    diffuseColor.rgb *= 0.66 + 0.62 * lookNoise(vLookLocal * 17.0);
                } else if (kind == 9.0) {
                    // A slip of paper with a word on it, in a hand nobody can read.
                    float row = floor(q.y * 6.5);
                    vec2 f = vec2(q.x, fract(q.y * 6.5));
                    float pen = lookNoise(vec3(f.x * 7.0 + row * 13.0, f.y * 3.4, seed + row));
                    float word = smoothstep(0.075, 0.03, abs(pen - 0.5)) * step(0.2, f.x) * step(f.x, 0.8)
                        * step(0.12, f.y) * step(f.y, 0.86);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.045, 0.09), word * 0.85 * near * step(row, 5.0));
                }
                ${more.fragment ?? ''}
                diffuseColor.rgb *= mix(uDusk * uDusk, vec3(1.0), vLight.x);`,
        },
        {
            glow: `
                totalEmissiveRadiance += diffuseColor.rgb * uLamp * vLight.y;
                if (kind == 6.0) {
                    float flick = 0.93 + 0.07 * sin(uTimeS * 7.0 + seed) * sin(uTimeS * 3.1 + seed * 2.0);
                    totalEmissiveRadiance += vColor.rgb * (0.10 + uNight * 1.5 * flick) * vFx.y;
                } else if (kind == 9.0) {
                    totalEmissiveRadiance += vColor.rgb * uJar * 0.5;
                }
                totalEmissiveRadiance += vec3(1.0, 0.62, 0.22) * propGlow;`,
        },
    )
}

/** The crowd at the ring: props that sway, look about, blink, hop and wave. `cheer` is 0 to 1. */
export function crowdMaterial(world: WorldUniforms, cheer: { value: number }): Material {
    return propMaterial(world, {
        uniforms: { uCheer: cheer },
        vertexPars: `
            uniform float uCheer;
            attribute float aWho; attribute vec4 aJoint; attribute vec3 aSkin;
            flat varying float vWho; varying vec3 vSkin;`,
        vertex: `
            vWho = aWho; vSkin = aSkin;
            float t = uTimeS;
            // Not everybody is as easily pleased.
            float glad = uCheer * (0.6 + 0.4 * fract(aWho * 7.3));
            vec2 to = normalize(vec2(${SITE.ring.x.toFixed(2)}, ${SITE.ring.z.toFixed(2)}) - aRoot.xz);
            vec3 ahead = vec3(to.x, 0.0, to.y), beside = vec3(to.y, 0.0, -to.x);
            if (abs(aJoint.w) > 0.5) {
                float side = aJoint.w > 1.5 ? -1.0 : aJoint.w;
                float shake = sin(t * (9.0 + 3.0 * aWho) + aWho * 30.0 + side);
                // Some throw up both arms, some only one.
                float eager = side > 0.0 ? 1.0 : 0.35 + 0.65 * step(0.45, fract(aWho * 13.7));
                float lift = aJoint.w > 1.5 ? glad * 0.22 * shake + 0.03 * sin(t * 1.1 + aWho * 9.0)
                    : glad * eager * (2.1 + 0.42 * shake) + 0.05 * sin(t * 1.4 + aWho * 17.0);
                lift *= side;
                vec3 arm = transformed - aJoint.xyz;
                float along = dot(arm, beside), forth = dot(arm, ahead);
                float ca = cos(lift), sa = sin(lift);
                transformed = aJoint.xyz + beside * (along * ca - arm.y * sa) + ahead * forth
                    + vec3(0.0, along * sa + arm.y * ca, 0.0);
            }
            vec3 d = transformed - aRoot.xyz;
            float upper = saturate(d.y * 1.4);
            float about = 0.34 * sin(t * (0.31 + 0.2 * aWho) + aWho * 40.0) * upper * (1.0 - glad);
            float cw = cos(about), sw = sin(about);
            d.xz = vec2(d.x * cw + d.z * sw, d.z * cw - d.x * sw);
            d += beside * sin(t * (1.1 + 0.5 * aWho) + aWho * 21.0) * (0.045 + 0.05 * glad) * d.y;
            float beat = abs(sin(t * (5.6 + 1.8 * aWho) + aWho * 25.0));
            d.y *= 1.0 + 0.010 * sin(t * 2.1 + aWho * 11.0) - glad * 0.13 * pow(1.0 - beat, 3.0);
            d.y += glad * 0.20 * beat;
            transformed = aRoot.xyz + d;`,
        fragmentPars: 'uniform float uCheer; flat varying float vWho; varying vec3 vSkin;',
        fragment: `
            if (kind == 10.0) {
                // q.x is the turn, 0.75 at the front; q.y the height, 0 to 1. The face is painted on.
                vec2 f = vec2((q.x - 0.75) * 1.72, q.y - 0.715);
                vec3 coat = diffuseColor.rgb;
                float style = floor(fract(vWho * 5.7) * 4.0);
                float mark = style < 0.5 ? step(0.62, fract(q.y * 9.0))
                    : style < 1.5 ? step(0.5, fract(q.x * 12.0)) * 0.7
                    : style < 2.5 ? smoothstep(0.30, 0.24, length(fract(vec2(q.x * 14.0, q.y * 8.0)) - 0.5))
                    : step(0.5, fract(q.x * 7.0 + q.y * 5.0)) * 0.6;
                coat = mix(coat, coat * vec3(0.58, 0.55, 0.64), mark * step(0.13, q.y));
                coat *= 1.0 - 0.45 * smoothstep(0.012, 0.004, abs(q.y - 0.125));
                float open = smoothstep(0.006, 0.002, abs(f.x)) * step(q.y, 0.5);
                coat *= 1.0 - 0.5 * open;
                vec2 b = vec2(f.x - 0.022, (fract(q.y * 8.0) - 0.5) / 8.0);
                coat = mix(coat, vec3(0.90, 0.72, 0.32), smoothstep(0.021, 0.016, length(b)) * step(q.y, 0.5) * step(0.14, q.y));
                vec3 skin = vSkin * (0.92 + 0.16 * lookNoise(vLookLocal * 9.0));
                float fur = smoothstep(0.23, 0.27, length(f * vec2(0.85, 1.05)) + 0.03 * lookNoise(vLookLocal * 22.0));
                skin = mix(skin, skin * vec3(0.55, 0.48, 0.52), fur);
                skin = mix(skin, skin * 0.5 + vec3(0.50, 0.42, 0.33), smoothstep(0.13, 0.08, length((f + vec2(0.0, 0.075)) * vec2(0.85, 1.25))) * 0.55);
                skin = mix(skin, vec3(0.83, 0.27, 0.19), 0.55 * smoothstep(0.065, 0.025, length(vec2(abs(f.x) - 0.165, f.y + 0.035) * vec2(0.9, 1.2))));
                vec2 e = vec2(abs(f.x) - 0.098, f.y - 0.042);
                float nap = smoothstep(0.965, 0.975, fract(uTimeS * (0.17 + 0.1 * vWho) + vWho * 9.0));
                float joy = step(0.45, uCheer) * step(0.4, fract(vWho * 17.0));
                float lid = max(nap, joy);
                float white = smoothstep(0.050, 0.044, length(e * vec2(1.0, 0.86)));
                float black = smoothstep(0.032, 0.027, length((e - vec2(-0.006, -0.004)) * vec2(1.0, 0.86)));
                float spark = smoothstep(0.012, 0.008, length(vec2(f.x > 0.0 ? e.x : -e.x, e.y) - vec2(0.010, 0.013)));
                vec3 eye = mix(mix(vec3(0.96, 0.92, 0.84), vec3(0.055, 0.03, 0.05), black), vec3(1.0), spark);
                // Shut: a line that hangs. Glad: one that arches.
                float bow = joy > 0.5 ? e.y + e.x * e.x * 11.0 - 0.018 : e.y - e.x * e.x * 7.0 + 0.014;
                float line = smoothstep(0.012, 0.007, abs(bow)) * step(abs(e.x), 0.047);
                skin = mix(skin, lid > 0.5 ? vec3(0.09, 0.035, 0.05) : eye, lid > 0.5 ? line : white);
                float brow = smoothstep(0.012, 0.007, abs(e.y - 0.078 - 0.03 * uCheer + e.x * (fract(vWho * 3.1) - 0.35) * 0.6)) * step(abs(e.x), 0.04);
                skin = mix(skin, vSkin * vec3(0.28, 0.20, 0.22), brow);
                vec2 m = vec2(f.x, f.y + 0.112);
                float grin = smoothstep(0.011, 0.006, abs(m.y - m.x * m.x * 4.5)) * step(abs(m.x), 0.07);
                float gape = smoothstep(0.0, 0.006, 0.058 * uCheer - length(vec2(m.x * 0.8, min(0.0, m.y) * 0.9 + max(0.0, m.y) * 4.0)));
                skin = mix(skin, vec3(0.11, 0.03, 0.045), max(grin, gape));
                skin = mix(skin, vec3(0.80, 0.27, 0.25), gape * smoothstep(0.034, 0.028, length(m + vec2(0.0, 0.05))));
                diffuseColor.rgb = mix(coat, skin, smoothstep(0.545, 0.553, q.y));
            }`,
    })
}

/** Grass seen as ground: brushed greens, trodden earth, puddles, snow, fallen leaves and petals. */
export function groundMaterial(world: WorldUniforms): Material {
    return clothe(
        new MeshLambertMaterial({ side: FrontSide }),
        world,
        {
            wrap: 0.35,
            mottle: 0.05,
            mottleScale: 1.4,
            rim: 0,
            vertexPars: 'attribute float aEdge; varying float vEdge;',
            vertex: 'vEdge = aEdge;',
            fragmentPars: 'varying float vEdge; float puddle = 0.0; float wave = 0.0;',
            fragment: `
                vec2 p = vLookLocal.xz;
                float high = vLookLocal.y;
                vec4 m = maskAt(p);
                vec3 grass = meadow(p, m);
                float close = saturate(1.5 - fwidth(p.x + p.y) * 14.0);
                float drift = lookNoise(vec3(p * 0.7, 9.0));
                float broad = strokes(p, vec2(1.5, 5.0), 2.0);
                float fine = mix(0.5, strokes(p + 3.0, vec2(4.6, 15.0), 5.0), close);
                float dab = broad * 0.62 + fine * 0.38;
                grass *= 0.74 + 0.52 * dab;
                grass = mix(grass, uGrassTip, smoothstep(0.66, 0.85, dab) * 0.34);
                float ragged = m.r + (dab - 0.5) * 0.42 + (fine - 0.5) * 0.22;
                float bare = smoothstep(0.40, 0.56, ragged);
                vec3 dirt = mix(uDirtDark, uDirt, saturate(0.2 + dab * 0.9));
                dirt = mix(dirt, uDirt * 1.5 + 0.03, smoothstep(0.78, 0.84, lookNoise(vec3(p * 9.0, 11.0))) * 0.55);
                dirt = mix(dirt, uDirtDark, smoothstep(0.62, 0.42, ragged) * 0.35);
                vec3 base = mix(grass, dirt, bare);
                // Clay and roots where the ground breaks off.
                float cliff = smoothstep(0.7, 2.6, vEdge + (dab - 0.5) * 1.3);
                float strata = lookNoise(vec3(high * 3.0 + dab, p * 0.4));
                base = mix(base, mix(uDirtDark, uDirt * 0.85, strata), cliff * 0.75);
                // Under the pond and the stream it is silt.
                base = mix(base, uDirtDark * 0.62, smoothstep(0.02, -0.22, high) * step(vEdge, 0.0) * (1.0 - cliff));
                float under = saturate(0.12 + m.a * 0.9 + m.g * 0.5) * uLitter;
                for (int i = 0; i < 2; i++) {
                    vec2 one = litter(p * (5.2 + float(i) * 1.7) + float(i) * 7.3, 0.33);
                    vec3 fallen = mix(uLeafLow, uLeafOther, fract(one.y * 7.0)) * (0.8 + 0.4 * fract(one.y * 13.0));
                    base = mix(base, fallen, one.x * step(fract(one.y * 3.7), under));
                }
                // Daisies and clover too small to be worth a stem.
                vec2 dq = p * 6.5;
                vec2 dn = floor(dq);
                vec2 df = fract(dq) - 0.5 - (vec2(lookHash(vec3(dn, 1.5)), lookHash(vec3(dn, 6.5))) - 0.5) * 0.68;
                float dr = length(df) * (0.9 + 0.5 * lookHash(vec3(dn, 17.5)));
                float da = atan(df.y, df.x);
                float drift2 = smoothstep(0.52, 0.72, lookNoise(vec3(p * 0.55, 21.0)));
                float daisy = step(lookHash(vec3(dn, 12.5)), drift2 * 0.6) * (1.0 - bare) * step(vEdge, 0.4)
                    * saturate(uFlowers.x + uFlowers.y * 0.7) * (1.0 - m.g * 0.6);
                vec3 daisyInk = lookHash(vec3(dn, 30.5)) > 0.25 ? vec3(0.93, 0.90, 0.80) : vec3(0.88, 0.55, 0.72);
                base = mix(base, base * 0.72, daisy * smoothstep(0.30, 0.16, length(df - vec2(0.05, 0.07))) * 0.7);
                base = mix(base, daisyInk, daisy * smoothstep(0.02, -0.02, dr - 0.13 - 0.045 * cos(da * 7.0)));
                base = mix(base, vec3(0.92, 0.55, 0.08), daisy * smoothstep(0.055, 0.035, dr));
                vec2 petal = litter(p * 9.0, 0.24);
                base = mix(base, uBlossom, petal.x * step(fract(petal.y * 5.1), uPetals * saturate(m.g * 1.3 + 0.03)));
                // Snow lies where nobody walks, and thin where they do.
                float lie = smoothstep(0.2, 0.5, uSnow * 1.25 - m.r * 0.42 * (1.25 - uSnow * 0.55)
                    - (dab - 0.5) * 0.35 - m.g * 0.25 - 0.1 * (1.0 - uSnow));
                vec3 snow = mix(vec3(0.58, 0.67, 0.88), vec3(0.86, 0.89, 0.97),
                    saturate(0.05 + drift * 0.9 + (broad - 0.5) * 0.35 + (fine - 0.5) * 0.4));
                float dent = 0.0;
                for (int i = 0; i < 4; i++) {
                    dent = max(dent, uFeet[i].w * smoothstep(uFeet[i].z, 0.0, distance(p, uFeet[i].xy)));
                }
                base = mix(base, snow * (1.0 - 0.18 * dent), lie);
                puddle = smoothstep(0.62, 0.68, m.r * 0.5 + lookNoise(vec3(p * vec2(1.0, 1.7), 31.0)) * 0.8 - 0.3 + uWet * 0.14)
                    * uWet * (1.0 - lie);
                wave = ringsAt(p) + uRain * (lookNoise(vec3(p * 14.0, uTimeS * 7.0)) - 0.5) * 0.7;
                base *= mix(1.0, 0.62, puddle);
                diffuseColor.rgb = base * mix(uDusk * uDusk * 1.1, vec3(1.0), 1.0 - m.g * 0.85);`,
        },
        {
            glow: `
                totalEmissiveRadiance += diffuseColor.rgb * uLamp * m.b;
                totalEmissiveRadiance += uSkyLight * puddle * saturate(0.5 + wave * 0.6);`,
            end: `
                gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist, smoothstep(1.2, 6.5, vEdge) * 0.96);`,
        },
    )
}

const GRASS_PLACE = `
    vec2 at = iRoot.xz;
    float ca = cos(iKind.x), sa = sin(iKind.x);
    vec3 blade = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca) * iRoot.w;
    // Too low to stand in front of anything, unless the camera is nearly on top of it.
    blade *= step(uClearM * 0.45, distance((modelMatrix * vec4(iRoot.xyz, 1.0)).xyz, cameraPosition));
`
const partBlades = (strength: number): string => `
    for (int i = 0; i < 4; i++) {
        vec2 away = at - uFeet[i].xy;
        float d = length(away);
        float push = uFeet[i].w * smoothstep(uFeet[i].z, uFeet[i].z * 0.25, d);
        lean += away / max(d, 0.05) * push * g * ${strength.toFixed(2)};
        blade.y *= 1.0 - 0.62 * push;
    }
`

/** Tufts of grass that take their color from the ground they stand on, bend in the wind and part round feet. */
export function grassMaterial(world: WorldUniforms): Material {
    return clothe(
        new MeshLambertMaterial({ side: DoubleSide }),
        world,
        {
            wrap: 0.35,
            mottle: 0,
            rim: 0,
            vertexPars: 'attribute vec4 iRoot; attribute vec3 iKind; varying vec3 vTuft; varying float vGlow;',
            vertex: `
                float g = position.y;
                ${GRASS_PLACE}
                vec4 m = maskAt(at);
                // Short grass is under the snow; the tall tufts stick out of it.
                blade.y *= uGrassHigh * (1.0 - uSnow * 0.35);
                blade *= 1.0 - smoothstep(0.25, 0.6, uSnow) * (1.0 - smoothstep(0.68, 0.8, iKind.z));
                float gust = lookNoise(vec3(at * 0.22 - uBlown * 0.35, 3.0));
                vec2 lean = uWind * g * g * (0.35 + gust * 1.3) * 0.055
                    * (0.8 + 0.35 * sin(uTimeS * 3.1 + iKind.y * 20.0 + at.x));
                ${partBlades(0.16)}
                transformed = iRoot.xyz + blade + vec3(lean.x, -dot(lean, lean) * 1.2, lean.y);
                vec3 root = meadow(at, m) * (0.92 + iKind.y * 0.16);
                root = mix(root, uDirt * 0.8, smoothstep(0.42, 0.62, m.r) * 0.35);
                // Some tufts are dry, some are blue with sap.
                vec3 tip = mix(root * 1.3, uGrassTip, 0.35 + 0.45 * iKind.y);
                tip = mix(tip, uGrassDeep * vec3(0.85, 1.15, 1.35), step(0.72, fract(iKind.y * 7.0)) * 0.75);
                vTuft = mix(root * 0.62, tip, smoothstep(0.0, 0.85, g)) * mix(uDusk * uDusk * 1.1, vec3(1.0), 1.0 - m.g * 0.85);
                vTuft = mix(vTuft, vec3(0.88, 0.92, 1.0), saturate(uSnow * 1.3 - 0.35) * g * 0.8);
                vGlow = m.b;`,
            fragmentPars: 'varying vec3 vTuft; varying float vGlow;',
            fragment: 'diffuseColor.rgb = vTuft;',
        },
        {
            oneNormal: true,
            normal: 'objectNormal = normalize(vec3(0.0, 1.0, 0.12));',
            glow: 'totalEmissiveRadiance += diffuseColor.rgb * uLamp * vGlow;',
        },
    )
}

/** Meadow flowers. `iKind` is turn, a season (0 to 3) and a roll of the dice; they are only up in their season. */
export function flowerMaterial(world: WorldUniforms): Material {
    return clothe(
        new MeshLambertMaterial({ side: DoubleSide, vertexColors: true }),
        world,
        {
            wrap: 0.6,
            mottle: 0,
            rim: 0.2,
            vertexPars: `
                attribute vec4 iRoot; attribute vec3 iKind; attribute vec3 iTint;
                varying vec3 vPetal; varying float vGlow;`,
            vertex: `
                float up = iKind.y < 0.5 ? uFlowers.x : iKind.y < 1.5 ? uFlowers.y : iKind.y < 2.5 ? uFlowers.z : uFlowers.w;
                up = smoothstep(iKind.z * 0.7, iKind.z * 0.7 + 0.3, up);
                float g = saturate(position.y);
                ${GRASS_PLACE}
                blade *= up;
                vec2 lean = uWind * g * 0.05 * (0.7 + 0.5 * sin(uTimeS * 2.6 + iKind.z * 20.0 + at.x));
                ${partBlades(0.2)}
                transformed = iRoot.xyz + blade + vec3(lean.x, 0.0, lean.y);
                vPetal = color.g > 0.99 ? iTint : color.g < 0.01 ? vec3(0.85, 0.50, 0.06)
                    : mix(uGrassDeep, uGrassTip, 0.4);
                vGlow = maskAt(at).b;`,
            fragmentPars: 'varying vec3 vPetal; varying float vGlow;',
            fragment: 'diffuseColor.rgb = vPetal;',
        },
        {
            oneNormal: true,
            normal: 'objectNormal = normalize(vec3(0.0, 1.0, 0.25));',
            glow: 'totalEmissiveRadiance += diffuseColor.rgb * uLamp * vGlow;',
        },
    )
}

const LEAF_PARS = 'attribute vec4 iAt; attribute vec4 iFace; attribute vec4 iTone; attribute vec4 iPlant;'
/** The iTone attribute: hue, shade, kind (0 broad leaf, 1 blossom tree, 2 evergreen, 3 berries), a roll of the dice. */
const alive = (from: string, to: string): string => `
    float live = iTone.z > 2.5 ? smoothstep(0.35, 0.8, uLeaves) : iTone.z > 1.5 ? 1.0
        : smoothstep(${from}, ${to}, max(uLeaves, iTone.z > 0.5 ? uBloom * 0.9 : 0.0));
`
const LEAF_PLACE = `
    ${alive('iTone.w * 0.85', 'iTone.w * 0.85 + 0.15')}
    vec3 axis = iFace.xyz;
    vec3 across = normalize(cross(axis, abs(axis.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 other = cross(across, axis);
    float cs = cos(iFace.w), sn = sin(iFace.w);
    vec3 flat1 = across * cs + other * sn, flat2 = other * cs - across * sn;
    transformed = iAt.xyz + (flat1 * position.x + axis * position.y + flat2 * position.z) * iAt.w * live;
`
const LEAF_INK = 'mix(uLeafLow, mix(uLeafHigh, uLeafOther, smoothstep(0.55, 0.95, iTone.x)), '

/** Tufts of leaves; a crown is a hundred of them round a dark heart. */
export function leafMaterial(world: WorldUniforms): Material {
    return clothe(
        new MeshLambertMaterial({ side: DoubleSide }),
        world,
        {
            wrap: 0.62,
            mottle: 0,
            rim: 0.55,
            snow: 1,
            vertexPars: `${LEAF_PARS} ${CLEAR_PARS} attribute vec2 aBlade;
                varying vec3 vLeaf; varying float vGlow; varying vec2 vBlade;`,
            vertex: `
                ${LEAF_PLACE}
                vBlade = aBlade;
                float gust = lookNoise(vec3(iAt.xz * 0.2 - uBlown * 0.3, 3.0));
                float flut = sin(uTimeS * (3.0 + iTone.w * 3.0) + iTone.w * 40.0 + position.x * 6.0);
                transformed.xz += uWind * (gust * 0.075 + flut * 0.014) * saturate(iAt.y * 0.35);
                transformed.y += flut * 0.012 * length(uWind);
                float tone = iTone.y * (0.72 + 1.1 * position.y);
                vec3 broad = ${LEAF_INK} saturate(tone * 1.15 - 0.12));
                float open = iTone.z > 0.5 && iTone.z < 1.5 ? smoothstep(iTone.w, iTone.w + 0.15, uBloom * 1.15) : 0.0;
                broad = mix(broad, uBlossom * (0.74 + 0.36 * tone), open) * (0.50 + 0.62 * tone);
                vec3 pine = mix(vec3(0.018, 0.082, 0.062), vec3(0.085, 0.215, 0.10), tone);
                vec3 berry = vec3(0.62, 0.06, 0.03) * (0.6 + iTone.x * 0.8);
                vLeaf = iTone.z > 2.5 ? berry : iTone.z > 1.5 ? pine : broad;
                vGlow = maskAt(iAt.xz).b * saturate(1.3 - iAt.y * 0.3);
                ${clearWhole('iPlant')}`,
            fragmentPars: `${CLEAR_PARS} varying vec3 vLeaf; varying float vGlow; varying vec2 vBlade;`,
            fragment: `
                ${CLEAR_REST}
                float wide = abs(vBlade.x);
                if (wide > sin(3.1416 * pow(vBlade.y, 0.8))) discard;
                diffuseColor.rgb = vLeaf * (0.82 + 0.3 * vBlade.y + 0.22 * smoothstep(0.14, 0.05, wide)
                    - 0.12 * step(0.0, vBlade.x));`,
        },
        {
            oneNormal: true,
            normal: 'objectNormal = normalize(iFace.xyz + vec3(0.0, 0.18, 0.0) + normal * 0.25);',
            glow: 'totalEmissiveRadiance += diffuseColor.rgb * uLamp * vGlow;',
        },
    )
}

const HEART_PLACE = `
    ${alive('0.25', '0.85')}
    vec3 dir = normalize(position);
    float lump = 0.86 + 0.16 * sin(dir.x * 5.0 + iTone.w * 30.0) * sin(dir.y * 6.0 + iTone.w * 17.0)
        + 0.1 * sin(dir.z * 9.0 + iTone.w * 9.0);
    transformed = iAt.xyz + dir * iFace.xyz * iAt.w * lump * live;
`

/** The dark, lumpy inside of a crown or a bush. It casts the shadow. */
export function heartMaterial(world: WorldUniforms): { material: Material; depth: Material } {
    const material = clothe(
        new MeshLambertMaterial(),
        world,
        {
            wrap: 0.6,
            mottle: 0.3,
            mottleScale: 5,
            rim: 0,
            vertexPars: `${LEAF_PARS} ${CLEAR_PARS} varying float vGlow; varying vec3 vLeaf; varying vec3 vLeafLit; varying vec3 vSpot; varying vec3 vFace;`,
            vertex: `
                ${HEART_PLACE}
                vSpot = transformed;
                vGlow = maskAt(iAt.xz).b * saturate(1.5 - iAt.y * 0.3);
                vFace = dir / iFace.xyz;
                float high = 0.5 + 0.5 * dir.y;
                float open = iTone.z > 0.5 && iTone.z < 1.5 ? uBloom : 0.0;
                vec3 broad = mix(${LEAF_INK} 0.12) * 0.62, uBlossom * vec3(0.50, 0.36, 0.60), open);
                vec3 lit = mix(${LEAF_INK} 0.75) * 0.95, uBlossom * vec3(0.98, 0.84, 0.92), open);
                bool pine = iTone.z > 1.5;
                vLeaf = (pine ? vec3(0.014, 0.060, 0.050) : broad) * (0.75 + 0.4 * high);
                vLeafLit = (pine ? vec3(0.05, 0.15, 0.085) : lit) * (0.55 + 0.5 * high);
                ${clearWhole('iPlant')}`,
            fragmentPars: `${CLEAR_PARS} varying float vGlow; varying vec3 vLeaf; varying vec3 vLeafLit; varying vec3 vSpot;
                varying vec3 vFace;`,
            fragment: `
                ${CLEAR_REST}
                // Three layers of painted leaves, the lowest lost in the dark, and a ragged edge.
                vec3 away = abs(vFace);
                vec2 q = away.y > max(away.x, away.z) ? vSpot.xz : away.x > away.z ? vSpot.zy : vSpot.xy;
                vec3 leaf = vLeaf * 0.42;
                float cover = 0.0;
                for (int i = 0; i < 3; i++) {
                    vec3 one = leafIn(q * (4.1 - float(i) * 0.35) + float(i) * 11.3);
                    vec3 tone = mix(vLeaf, vLeafLit, one.z * 0.55 + float(i) * 0.16) * (0.62 + 0.24 * float(i));
                    leaf = mix(leaf, tone * (1.0 + 0.3 * one.y), one.x);
                    cover = max(cover, one.x);
                }
                float edge = abs(dot(normalize(vNormal), normalize(vViewPosition)));
                if (cover < 0.5 && edge < 0.42) discard;
                diffuseColor.rgb = leaf * (0.8 + 0.4 * lookM);`,
        },
        {
            normal: 'objectNormal = normalize(position / iFace.xyz);',
            glow: 'totalEmissiveRadiance += diffuseColor.rgb * uLamp * vGlow * 0.8;',
        },
    )
    return { material, depth: depthFor(world, LEAF_PARS, HEART_PLACE) }
}

/** Pond and stream. `aWater`: depth in meters, how fast it runs, distance along. */
export function waterMaterial(world: WorldUniforms): Material {
    return clothe(
        new MeshLambertMaterial(),
        world,
        {
            wrap: 0.6,
            mottle: 0,
            rim: 0,
            vertexPars: 'attribute vec3 aWater; varying vec3 vWater;',
            vertex: 'vWater = aWater;',
            fragmentPars: 'varying vec3 vWater; float shine = 0.0; float foam = 0.0;',
            fragment: `
                vec2 p = vLookLocal.xz;
                float t = uTimeS;
                float run = vWater.y;
                vec2 drift = run > 0.01 ? vec2(vWater.z * 1.1 - t * 1.15, dot(p, vec2(0.7, -0.6)) * 3.2)
                    : p * 1.15 + uBlown * 0.10;
                float w1 = lookNoise(vec3(drift * 1.6, t * 0.22));
                float w2 = lookNoise(vec3(drift * vec2(3.1, 4.4) + w1 * 1.7, t * 0.34));
                float rings = ringsAt(p) + uRain * (lookNoise(vec3(p * 12.0, t * 8.0)) - 0.5) * 0.9;
                float depth = vWater.x;
                vec3 water = mix(vec3(0.15, 0.40, 0.33), vec3(0.015, 0.125, 0.17),
                    smoothstep(0.02, 0.5, depth + (w1 - 0.5) * 0.16));
                float stroke = smoothstep(0.58, 0.72, w2) - smoothstep(0.74, 0.9, w2);
                float lap = depth - 0.045 - 0.028 * sin(t * 0.9 + w1 * 7.0);
                foam = smoothstep(0.012, 0.0, abs(lap)) * (0.25 + 0.6 * w2) + 0.55 * smoothstep(0.03, 0.0, depth + (w2 - 0.5) * 0.05);
                foam += run * smoothstep(0.62, 0.8, w2) * 0.55;
                shine = 0.30 + 0.50 * stroke + rings * 0.75;
                float hard = 0.62 - uIce * 0.7;
                float ice = uIce * smoothstep(hard, hard + 0.13, 1.0 - depth + w1 * 0.4) * (1.0 - run * 0.75);
                float fern = lookNoise(vec3(p * 3.0 + lookNoise(vec3(p * 9.0, 1.0)), 2.0));
                float scratch = smoothstep(0.03, 0.0, abs(lookNoise(vec3(p * 1.7, 6.0)) - 0.5));
                vec3 frost = mix(vec3(0.42, 0.62, 0.74), vec3(0.86, 0.93, 1.0),
                    smoothstep(0.45, 0.75, fern) * 0.8 + scratch * 0.6);
                water = mix(water, vec3(0.78, 0.90, 0.88), saturate(foam) * 0.62);
                diffuseColor.rgb = mix(water, frost, ice);
                shine *= 1.0 - ice * 0.85;`,
        },
        {
            glow: `
                float graze = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
                totalEmissiveRadiance += uSkyLight * mix(1.0, 0.42, uNight) * saturate(shine) * (0.3 + 0.8 * graze);
                totalEmissiveRadiance += uLamp * maskAt(vLookLocal.xz).b * (0.05 + 0.42 * saturate(shine));
                totalEmissiveRadiance += vec3(0.09, 0.11, 0.18) * smoothstep(0.4, 0.95, shine) * uNight;`,
        },
    )
}
