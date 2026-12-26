import { clamp, dice } from './mesh.ts'

// Measurements in the town's original tile coordinates. Only stature is specified
// in meters. Shoulder, hip and girth are relative to the old tailor's pattern.
export const unitsPerMeter = 1.18
export const builds = ['Average', 'Rangy', 'Broad', 'Stout', 'Slight', 'Elder', 'Wide hips', 'Youth'] as const
// Stature, leg fraction, shoulder, chest depth, belly, hip, arm, pitch, age.
const blocks = [
    [1.78, 0.481, 0.84, 0.89, 0.9, 0.87, 1, 0.018, 0.38],
    [1.95, 0.509, 0.78, 0.77, 0.78, 0.77, 1.1, 0.024, 0.36],
    [1.82, 0.473, 1.075, 1.16, 1.04, 0.97, 1.05, -0.018, 0.45],
    [1.68, 0.443, 0.947, 1.19, 1.49, 1.24, 0.93, 0.04, 0.58],
    [1.6, 0.478, 0.687, 0.696, 0.715, 0.72, 0.89, 0.025, 0.32],
    [1.65, 0.472, 0.77, 0.813, 0.945, 0.88, 0.99, 0.225, 0.91],
    [1.71, 0.468, 0.805, 0.887, 1.038, 1.27, 0.962, 0.012, 0.42],
    [1.52, 0.468, 0.63, 0.65, 0.71, 0.665, 0.824, 0.008, 0.12],
] as const
// Deal from a shuffled deck so even a small street has several distinct builds.
// Independent noise below keeps two people dealt the same block from being twins.
const deck = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 6]
const deal = dice(812)
for (let i = deck.length - 1; i > 0; i--) {
    const k = Math.floor(deal() * (i + 1))
    const temp = deck[i] ?? 0
    deck[i] = deck[k] ?? 0
    deck[k] = temp
}

export function measure(seed: number, style = 0, block = -1) {
    const random = dice(Math.imul(seed + 17, 0x9e3779b1))
    const roll = random()
    const offset = Math.floor((seed - 1) / 12)
    const slot = (((seed - 1 + offset * 5) % 12) + 12) % 12
    const trade = style === 5 ? 2 : style === 4 ? 6 : style === 6 ? 1 : -1
    const type = block >= 0 ? block : trade >= 0 && roll < 0.24 ? trade : (deck[slot] ?? 0)
    const [meters, leg, span, rib, girth, pelvis, sleeve, stoop, years] = blocks[type] ?? blocks[0]
    const noise = () => random() - 0.5
    const stature = meters + noise() * 0.075
    const bone = noise() * 0.09
    const mass = noise() * 0.134
    const height = stature * unitsPerMeter
    const legs = height * (leg + 0.024 * noise())
    const head = 0.274 + noise() * 0.009
    const shoulder = span + bone + 0.21 * mass
    const chest = rib + 0.53 * bone + 0.77 * mass
    const waist = girth + mass
    const hip = pelvis + 0.64 * bone + 0.36 * mass
    const arm = sleeve + 0.37 * (stature - meters) + 0.068 * noise()
    const age = clamp(years + noise() * 0.149)
    const pitch = stoop + 0.033 * noise()
    const strength = clamp((shoulder - 0.8) * 3.8)
    const weight = clamp((waist - 0.66) * 1.09 + 0.34 * strength)
    const thickness = 0.725 + 0.65 * (shoulder - 0.8) + 0.21 * (waist - 0.9) + strength * 0.123
    const nose = noise()
    const lean = noise() > 0 ? 1 : -1
    const pace = (1.015 / legs) * (1.04 - weight * 0.11)
    const heightCode = Math.round((height - 1.65) * 160)
    const widthCode = Math.round(shoulder * 100)
    return {
        seed,
        type,
        height,
        head,
        legs,
        shoulder,
        chest,
        waist,
        hip,
        arm,
        age,
        pitch,
        weight,
        thickness,
        nose,
        lean,
        pace,
        distant: heightCode * 128 + widthCode,
    }
}
export type Body = ReturnType<typeof measure>
export const standard = measure(0, 0, 0)
export const playerBody = measure(17, 0, 0)
export const nellBody = measure(3, 1, 6)
export const blueBody = measure(5, 1, 5)
export const visitorBody = measure(23, 2, 1)
