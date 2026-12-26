export const BPM = [96, 108, 120] as const

export interface Cue {
    stage: number
    beat: number
    seconds: number
    frenzy: boolean
    order: string
    warn: boolean
    impact: boolean
    boss: boolean
    demo: boolean
    wind: number
    finish: boolean
}
