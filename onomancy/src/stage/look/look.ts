import type { Material, MeshLambertMaterial, MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three'
import { Color, ShaderChunk, Vector2, Vector3 } from 'three'

/**
 * The one look of the whole game: soft wrapped light with a painted edge, colored shade in place of grey, a warm rim,
 * and brush mottling that lives in the object, so that nothing reads as flat plastic. Creature and world share it.
 * The uniforms are global: the world sets the weather once and everything follows.
 */
export const look = {
    uTimeS: { value: 0 },
    /** Wind direction times strength, m/s-ish. */
    uWind: { value: new Vector2(0.6, 0.25) },
    /** 0 to 1: snow lying on whatever faces up. */
    uSnow: { value: 0 },
    /** 0 to 1: rain-darkened, and a little shiny. */
    uWet: { value: 0 },
    uRim: { value: new Color('#ffe2b8') },
    uRimStrength: { value: 0.35 },
    /** What stands closer to the camera than this many meters dissolves, when its material `clears`. */
    uClearM: { value: 0 },
    /** Direction toward the sun or moon, world space. */
    uSunDir: { value: new Vector3(0.4, 0.8, 0.45).normalize() },
}

export interface DressOptions {
    /** 0 to 1: how far light wraps past the terminator. Fur about 0.7, wood 0.4. */
    wrap?: number
    /** 0 to 1: brush mottling. */
    mottle?: number
    /** Mottling cells per meter. */
    mottleScale?: number
    /** Multiplies the rim light. */
    rim?: number
    /** How much snow settles on it, 0 to 1. */
    snow?: number
    /** It dissolves when it stands between the camera and what the camera looks at. */
    clears?: boolean
    /** More GLSL. `vertex` runs after `#include <begin_vertex>` and may move `transformed`; it can read `aLook`. */
    vertexPars?: string
    vertex?: string
    fragmentPars?: string
    /** Runs after `#include <color_fragment>` and may change `diffuseColor`. */
    fragment?: string
    uniforms?: Record<string, { value: unknown }>
}

const NOISE = `
float lookHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1); p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float lookNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(lookHash(i), lookHash(i + vec3(1,0,0)), f.x),
                   mix(lookHash(i + vec3(0,1,0)), lookHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(lookHash(i + vec3(0,0,1)), lookHash(i + vec3(1,0,1)), f.x),
                   mix(lookHash(i + vec3(0,1,1)), lookHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`

const SNOW = (most: number): string => `
float lookSnow = smoothstep(0.35, 0.75, lookUp + (lookM - 0.5) * 0.5) * uSnow;
vec3 lookLit = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.04));
outgoingLight = mix(outgoingLight, lookLit * vec3(0.86, 0.91, 1.0), lookSnow * ${most.toFixed(2)});
`

/** An ordered fade: each pixel has its own threshold, so nothing needs sorting. */
const CLEAR = `
float lookGone = smoothstep(uClearM, uClearM * 0.92, length(vViewPosition));
if (lookGone > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard;
`

/** Gives a Lambert or Standard material the look. Call once, right after making it. */
export function dress<T extends MeshLambertMaterial | MeshStandardMaterial>(
    material: T,
    options: DressOptions = {},
): T {
    const { wrap = 0.5, mottle = 0.12, mottleScale = 5, rim = 1, snow = 0, clears = false } = options
    const base: Material = material
    base.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
        Object.assign(shader.uniforms, look, options.uniforms)
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>\nvarying vec3 vLookLocal;\nvarying vec3 vLookUp;\nuniform float uTimeS;
                uniform vec2 uWind;
                ${NOISE}
${options.vertexPars ?? ''}`,
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>\nvLookLocal = position;\nvLookUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
                ${options.vertex ?? ''}`,
            )
        const ramp = `float dotNL = dot(geometryNormal, directLight.direction);
            dotNL = smoothstep(-${wrap.toFixed(3)}, 1.0, dotNL) * ${(1 + wrap * 0.12).toFixed(3)};`
        const soften = (chunk: string): string =>
            chunk.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', ramp)
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>\nvarying vec3 vLookLocal;\nvarying vec3 vLookUp;\nuniform float uTimeS;
                uniform float uSnow;
                uniform float uWet;
                uniform float uClearM;\nuniform vec3 uRim;\nuniform float uRimStrength;
                ${NOISE}\n${options.fragmentPars ?? ''}`,
            )
            .replace('#include <lights_lambert_pars_fragment>', () => soften(chunks.lambert))
            .replace('#include <lights_physical_pars_fragment>', () => soften(chunks.physical))
            .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                ${clears ? CLEAR : ''}
                float lookM = lookNoise(vLookLocal * ${mottleScale.toFixed(3)}) * 0.65
                    + lookNoise(vLookLocal * ${(mottleScale * 2.7).toFixed(3)}) * 0.35;
                diffuseColor.rgb *= 1.0 + (lookM - 0.5) * ${(mottle * 2).toFixed(3)};
                ${options.fragment ?? ''}`,
            )
            .replace(
                '#include <opaque_fragment>',
                `float lookUp = dot(normal, normalize(vLookUp));
                ${snow > 0 ? SNOW(snow) : ''}
                outgoingLight *= 1.0 - uWet * 0.22;
                float lookRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
                outgoingLight += uRim * lookRim * uRimStrength * ${rim.toFixed(3)}
                    * (0.45 + 0.55 * saturate(lookUp + 0.3))
                    * (0.35 + diffuseColor.rgb);
                #include <opaque_fragment>`,
            )
    }
    base.customProgramCacheKey = () =>
        JSON.stringify([
            wrap,
            mottle,
            mottleScale,
            rim,
            snow,
            clears,
            options.vertexPars,
            options.vertex,
            options.fragmentPars,
            options.fragment,
        ])
    return material
}

const chunks = {
    lambert: ShaderChunk.lights_lambert_pars_fragment,
    physical: ShaderChunk.lights_physical_pars_fragment,
}
