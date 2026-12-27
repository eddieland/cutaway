import type { Color, Vector2 } from 'three'
import { CustomBlending, DoubleSide, MeshLambertMaterial, OneFactor, ZeroFactor } from 'three'

import { dress } from '../look/look.ts'
import type { CoatId, PupilId } from '../looks/looks.ts'

/** What the animator and the week change on the skin without a rebuild. One set for each animal. */
export interface SkinUniforms {
    uBlush: { value: number }
    uDirt: { value: number }
    uGrey: { value: number }
    uTallM: { value: number }
    /** Above 0 there is a night sky in its coat. The number is how small it is. */
    uNight: { value: number }
}

export interface EyeUniforms {
    /** Radians: left (toward +x) and up. */
    uGaze: { value: Vector2 }
    /** 0 a pinprick, 1 wide open. */
    uPupil: { value: number }
    /** How far the upper lid is down, 0 to 1, for its shadow. */
    uLid: { value: number }
    uIris: { value: Color }
    uWhite: { value: Color }
}

const MASK_VERTEX_PARS = `
attribute vec4 aMask;
varying vec4 vMask;
`
/** Loose ends move in the wind. */
const MASK_VERTEX = `
vMask = aMask;
transformed.xz += uWind * aMask.z * 0.02 * sin(uTimeS * 2.6 + position.x * 9.0 + position.z * 7.0 + position.y * 4.0);
`
const MARK_VERTEX_PARS = `
attribute vec4 aMark;
varying vec4 vMark;
`
/** The edge of a marking, found for every pixel and ragged like hair. */
const MARK_FRAGMENT = `
float markEdge = vMark.w + (lookNoise(vLookLocal * 42.0) - 0.5) * 0.16;
float markSoft = max(fwidth(vMark.w) * 0.8, 0.05);
diffuseColor.rgb = mix(diffuseColor.rgb, vMark.rgb, smoothstep(0.5 - markSoft, 0.5 + markSoft, markEdge));
`
const SKIN_FRAGMENT_PARS = `
varying vec4 vMask;
uniform float uBlush;
uniform float uDirt;
uniform float uGrey;
uniform float uTallM;
uniform float uNight;
uniform vec3 uSunDir;
`
/**
 * Stars that go in and out, and a band of pale cloud. They shine by themselves. The sky is only where the coat has the
 * blue of the night: a roof of grass, a sock, and smoke stay what they are.
 */
const NIGHT = `
if (uNight > 0.0) {
    // By share, so that its darkest feet are night too.
    float night = smoothstep(0.35, 0.6, 1.0 - max(diffuseColor.r, diffuseColor.g) / max(diffuseColor.b, 0.001));
    vec3 sky = vLookLocal * uNight;
    float band = smoothstep(0.5, 0.85, lookNoise(sky * vec3(2.6, 4.2, 2.6) + 3.0)) * night;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.16, 0.5), band * 0.55);
    totalEmissiveRadiance += vec3(0.07, 0.035, 0.13) * band;
    for (int i = 0; i < 2; i++) {
        vec3 q = sky * (i == 0 ? 5.0 : 12.0) + float(i) * 5.3;
        vec3 cell = floor(q);
        float roll = fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        vec3 off = fract(vec3(roll * 17.3, roll * 61.7, roll * 113.1)) * 0.5 - 0.25;
        float star = smoothstep(i == 0 ? 0.25 : 0.19, 0.08, length(fract(q) - 0.5 - off)) * step(i == 0 ? 0.35 : 0.5, roll);
        float glow = 0.65 + 0.35 * sin(uTimeS * (0.8 + roll * 2.4) + roll * 40.0);
        totalEmissiveRadiance += star * glow * night * 1.5 * mix(vec3(1.0, 0.86, 0.55), vec3(0.72, 0.86, 1.0), step(0.75, roll));
    }
}
`
/** A guess at how much light there is, for shine that has to go out at night. */
const LIGHT = `
vec3 sceneLight = ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
    sceneLight += hemisphereLights[0].skyColor * 0.8;
#endif
#if NUM_DIR_LIGHTS > 0
    sceneLight += directionalLights[0].color * 0.45;
#endif
sceneLight *= 0.32;
`
const SKIN_FRAGMENT = `
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.27, 0.3), vMask.x * (0.1 + uBlush * 0.5));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.69, 0.68),
    smoothstep(0.35, 0.75, vMask.y * uGrey * 1.5 + (lookNoise(vLookLocal * 60.0) - 0.5) * 0.5 * uGrey));
float mudEdge = vLookLocal.y / uTallM * 0.85 + lookNoise(vLookLocal * 9.0) * 0.55 + lookNoise(vLookLocal * 31.0) * 0.16;
float mud = 1.0 - smoothstep(uDirt * 1.25 - 0.1, uDirt * 1.25 + 0.03, mudEdge);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.075, 0.045) * (0.8 + 0.5 * lookM), mud * 0.88);
`
/** Shine for anything wet, waxed or polished: a tight glint of the sun, a soft window, and light off the ground. */
const SHEEN = (gloss: string): string => `
{
    ${LIGHT}
    vec3 sheenN = normalize(vNormal);
    vec3 sheenV = normalize(vViewPosition);
    vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
    float facing = clamp(dot(sheenN, sheenV), 0.0, 1.0);
    float glint = pow(clamp(dot(sheenN, normalize(sunV + sheenV)), 0.0, 1.0), 70.0) * smoothstep(0.0, 0.3, dot(sheenN, sunV));
    float window = smoothstep(0.62, 0.1, length(sheenN.xy - vec2(-0.1, 0.62))) * smoothstep(0.02, 0.3, facing);
    float bounce = pow(1.0 - facing, 3.0) * smoothstep(0.3, -0.6, sheenN.y);
    totalEmissiveRadiance += sceneLight * (${gloss}) * (glint * 0.75 + window * 0.2 + bounce * (0.1 + 0.5 * diffuseColor.rgb));
}
`

/** Felt: small tufts that catch the light, and hollows between them. It stands beside fur without looking wet. */
const FELT = `
float tuft = lookNoise(vLookLocal * 34.0) * 0.6 + lookNoise(vLookLocal * 95.0) * 0.4;
diffuseColor.rgb *= 0.8 + 0.4 * tuft;
`

/** `clothed` is for a person, who is made of felt from the hat to the boots. */
export function skinMaterial(coat: CoatId, uniforms: SkinUniforms, clothed = false): MeshLambertMaterial {
    const options = {
        vertexPars: MASK_VERTEX_PARS + MARK_VERTEX_PARS,
        vertex: `${MASK_VERTEX}
            vMark = aMark;`,
        fragmentPars: `${SKIN_FRAGMENT_PARS}
            varying vec4 vMark;`,
        uniforms: { ...uniforms },
    }
    if (clothed) {
        return dress(new MeshLambertMaterial({ vertexColors: true }), {
            ...options,
            wrap: 0.7,
            mottle: 0.1,
            mottleScale: 7,
            rim: 1.5,
            fragment: MARK_FRAGMENT + SKIN_FRAGMENT + FELT,
        })
    }
    if (coat === 'slick') {
        return dress(new MeshLambertMaterial({ vertexColors: true }), {
            ...options,
            wrap: 0.45,
            mottle: 0.07,
            mottleScale: 6,
            rim: 1.4,
            fragment: MARK_FRAGMENT + SKIN_FRAGMENT + NIGHT + SHEEN('0.95'),
        })
    }
    return dress(new MeshLambertMaterial({ vertexColors: true }), {
        ...options,
        wrap: 0.6,
        mottle: 0.14,
        mottleScale: 8,
        rim: 0.9,
        // Lips and eyelids are skin too, and they are warm.
        snow: 0.25,
        fragment: MARK_FRAGMENT + SKIN_FRAGMENT + NIGHT,
    })
}

export function furMaterial(uniforms: SkinUniforms, strandsPerM: number): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ vertexColors: true })
    material.alphaToCoverage = true
    // Soft edges without see-through pixels: the color replaces what is there, and the canvas stays opaque.
    material.blending = CustomBlending
    material.blendSrc = OneFactor
    material.blendDst = ZeroFactor
    material.blendSrcAlpha = ZeroFactor
    material.blendDstAlpha = OneFactor
    return dress(material, {
        wrap: 0.75,
        mottle: 0.1,
        mottleScale: 8,
        rim: 1.5,
        snow: 1,
        uniforms: { ...uniforms, uStrands: { value: strandsPerM } },
        vertexPars: `${MASK_VERTEX_PARS}${MARK_VERTEX_PARS}
            attribute vec4 aRoot;
            varying vec4 vRoot;`,
        vertex: `${MASK_VERTEX}
            vRoot = aRoot;
            vMark = aMark;
            transformed.xz += uWind * aRoot.w * aRoot.w * 0.004 * sin(uTimeS * 3.0 + position.x * 13.0 + position.y * 9.0);`,
        fragmentPars: `${SKIN_FRAGMENT_PARS}
            varying vec4 vRoot;
            varying vec4 vMark;
            uniform float uStrands;`,
        fragment: `
            float hair = lookNoise(vRoot.xyz * uStrands) * 0.62 + lookNoise(vRoot.xyz * uStrands * 0.43 + 7.0) * 0.38;
            float graze = abs(dot(normalize(vNormal), normalize(vViewPosition)));
            float cut = 0.2 + vRoot.w * 0.5 + smoothstep(0.4, 0.0, graze) * vRoot.w * 0.16;
            float soft = max(fwidth(hair), 0.02);
            diffuseColor.a = clamp((hair - cut) / soft + 0.5, 0.0, 1.0);
            if (diffuseColor.a < 0.02) discard;
            ${MARK_FRAGMENT}
            ${SKIN_FRAGMENT}
            ${NIGHT}
            diffuseColor.rgb *= mix(0.66, 1.16, vRoot.w) * (0.86 + 0.3 * hair);`,
    })
}

/** Tufts, feathers and leaves: thin things seen from both sides. */
export function tuftMaterial(uniforms: SkinUniforms): MeshLambertMaterial {
    return dress(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), {
        wrap: 0.7,
        mottle: 0.1,
        mottleScale: 14,
        rim: 1.2,
        snow: 1,
        uniforms: { ...uniforms },
        vertexPars: `${MASK_VERTEX_PARS}
            attribute vec4 aRoot;
            varying vec4 vRoot;`,
        vertex: `${MASK_VERTEX}
            vRoot = aRoot;`,
        fragmentPars: `${SKIN_FRAGMENT_PARS}
            varying vec4 vRoot;`,
        // A lock is a bundle of hairs: streaks along it, and an end that frays.
        fragment: `
            float hairs = lookNoise(vec3(vRoot.x * 3.6, vRoot.y * 0.8, vRoot.z * 7.0)) * 0.65
                + lookNoise(vec3(vRoot.x * 9.0, vRoot.y * 1.4, vRoot.z * 3.0)) * 0.35;
            if (vRoot.w > 0.5 && hairs < (vRoot.y - 0.35) * 0.95 - 0.06) discard;
            ${SKIN_FRAGMENT}
            ${NIGHT}
            diffuseColor.rgb *= mix(1.0, 0.72 + 0.56 * hairs, vRoot.w * 0.8 + 0.12);`,
    })
}

/** Horn, claw, tooth, nose, shell, stone: whatever would click if you tapped it. `aMask.w` is its polish. */
export function hardMaterial(uniforms: SkinUniforms): MeshLambertMaterial {
    return dress(new MeshLambertMaterial({ vertexColors: true }), {
        wrap: 0.35,
        mottle: 0.16,
        mottleScale: 16,
        rim: 1,
        snow: 0.25,
        uniforms: { ...uniforms },
        vertexPars: MASK_VERTEX_PARS,
        vertex: MASK_VERTEX,
        fragmentPars: SKIN_FRAGMENT_PARS,
        fragment: SKIN_FRAGMENT + SHEEN('vMask.w * 1.1'),
    })
}

const PUPIL: Record<PupilId, string> = {
    round: 'length(q) - s',
    slot: 'length(vec2(q.x * (2.9 - 1.7 * uPupil), q.y * 0.86)) - s * 1.12',
    bar: 'length(max(abs(q) - vec2(s * 1.05, s * 0.18), 0.0)) - s * 0.3',
    star: 'length(q) - s * (0.92 + 0.3 * cos(atan(q.x, q.y) * 5.0))',
    heart: 'heart(q / s) * s',
}

/** A boot button, sewn on: black, round and polished, with one window in it. A person has these. */
export function beadMaterial(): MeshLambertMaterial {
    return dress(new MeshLambertMaterial({ color: '#1f1315' }), {
        wrap: 0.6,
        mottle: 0,
        rim: 0.5,
        uniforms: {},
        fragment: `
            {
                ${LIGHT}
                vec3 n = normalize(vNormal);
                float window = 1.0 - smoothstep(0.17, 0.23, length(n.xy - vec2(-0.3, 0.4)));
                totalEmissiveRadiance += (sceneLight + 0.12) * window;
            }`,
    })
}

/** Wet, deep and awake. The iris lies behind the surface, so it slides against the rim as you move around it. */
export function eyeMaterial(pupil: PupilId, uniforms: EyeUniforms): MeshLambertMaterial {
    return dress(new MeshLambertMaterial({ color: '#ffffff' }), {
        wrap: 0.8,
        mottle: 0,
        rim: 0.35,
        uniforms: { ...uniforms },
        vertexPars: `
            attribute vec3 aDir;
            attribute vec3 aRight;
            attribute vec3 aUp;
            attribute vec3 aRest;
            varying vec3 vDir;
            varying vec3 vSee;
            varying vec3 vRest;`,
        vertex: `
            vDir = aDir;
            vRest = aRest;
            {
                mat4 place = modelViewMatrix;
                #ifdef USE_SKINNING
                    place = modelViewMatrix * skinMatrix;
                #endif
                vec3 eyeR = normalize(mat3(place) * aRight);
                vec3 eyeU = normalize(mat3(place) * aUp);
                vec3 see = -(place * vec4(position, 1.0)).xyz;
                vSee = vec3(dot(see, eyeR), dot(see, eyeU), dot(see, cross(eyeR, eyeU)));
            }`,
        fragmentPars: `
            varying vec3 vDir;
            varying vec3 vSee;
            varying vec3 vRest;
            uniform vec2 uGaze;
            uniform float uPupil;
            uniform float uLid;
            uniform vec3 uIris;
            uniform vec3 uWhite;
            vec3 aim(vec3 d, vec2 a) {
                float c = cos(a.x); float s = sin(a.x);
                d = vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
                c = cos(a.y); s = sin(a.y);
                return vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c);
            }
            float heart(vec2 p) {
                p.x = abs(p.x); p.y = p.y * 1.05 + 0.55;
                if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.3536;
                float m = 0.5 * max(p.x + p.y, 0.0);
                return sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(p - m, p - m))) * sign(p.x - p.y);
            }`,
        fragment: `
            vec2 turnBy = uGaze + vRest.xy;
            vec3 ball = normalize(vDir);
            vec3 d = aim(ball, turnBy);
            vec3 see = aim(normalize(vSee), turnBy);
            const float IRIS = 0.84;
            vec2 q = d.xy / IRIS;
            float r = length(q);
            float inside = step(0.0, d.z);
            vec2 deep = q - see.xy / max(see.z, 0.35) * 0.2 * max(0.0, 1.0 - r * r * 0.8);
            float rr = length(deep);
            float around = atan(deep.x, deep.y);
            float fiber = lookNoise(vec3(around * 7.0, rr * 1.6, vRest.z)) * 0.6 + lookNoise(vec3(around * 19.0, rr * 3.0, 2.0)) * 0.4;
            vec3 iris = uIris * (0.62 + 0.62 * fiber);
            iris *= 0.42 + 1.25 * smoothstep(0.75, -0.95, deep.y);
            iris = mix(iris, uIris * uIris * 0.32, smoothstep(0.7, 0.98, r));
            iris += uIris * 0.3 * smoothstep(0.5, 0.2, abs(rr - 0.55)) * fiber;
            float s = mix(0.3, 0.78, uPupil);
            float open = 0.0;
            { vec2 q = deep; float hole = ${PUPIL[pupil]};
              open = smoothstep(0.05, -0.03, hole);
              iris = mix(iris, vec3(0.012, 0.008, 0.018), open); }
            float edge = max(fwidth(r), 0.012);
            vec3 white = uWhite * (0.72 + 0.28 * smoothstep(0.15, 0.85, ball.z));
            white = mix(white, uWhite * vec3(0.97, 0.72, 0.66), smoothstep(0.7, 0.98, abs(ball.x)) * 0.45);
            diffuseColor.rgb = mix(white, iris, inside * (1.0 - smoothstep(1.0 - edge * 1.6, 1.0 + edge, r)));
            float shade = smoothstep(mix(1.05, 0.05, uLid), mix(0.3, -0.75, uLid), ball.y);
            diffuseColor.rgb *= mix(vec3(0.42, 0.34, 0.45), vec3(1.0), shade);
            {
                ${LIGHT}
                vec3 n = normalize(vNormal);
                vec2 w = abs(n.xy - vec2(-0.27, 0.36));
                float big = 1.0 - smoothstep(0.125, 0.16, length(max(w - 0.05, 0.0)) + 0.05);
                float small = 1.0 - smoothstep(0.045, 0.075, length(n.xy - vec2(0.24, -0.26)));
                float glow = smoothstep(0.75, 0.2, length(n.xy - vec2(0.12, -0.42)));
                totalEmissiveRadiance += (sceneLight + 0.12) * (big * 1.15 + small * 0.6)
                    + sceneLight * uIris * glow * inside * (1.0 - smoothstep(0.75, 1.0, r)) * (0.34 - 0.3 * open);
            }`,
    })
}
