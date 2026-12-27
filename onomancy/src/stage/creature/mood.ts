import { smoothstep } from '../core/rng.ts'
import type { Temperament } from '../looks/looks.ts'
import type { Pose } from './pose.ts'
import type { Feeling } from './types.ts'

/** Sinks for four seconds, then catches itself. */
function nod(t: number): number {
    const x = (t / 4.6) % 1
    return 0.12 + 0.42 * x * x * (1 - smoothstep(0.9, 0.97, x))
}

/** How it feels, in every part that shows it at once. `t` is seconds, for whatever trembles or wags. */
export function addMood(p: Pose, f: Feeling, temper: Temperament, t: number): void {
    const { joy, fear, anger, sad, tired } = f
    // One feeling is on top at a time. A smile in the middle of a fright would say nothing.
    const glad = joy * (1 - Math.max(fear, anger * 0.8, sad * 0.8))
    const cross = anger * (1 - fear * 0.6)
    const low = sad * (1 - anger * 0.6)
    const slow = tired * (1 - Math.max(fear * 0.8, anger * 0.4))

    p.smile += glad * 1 - cross * 0.85 - low * 1 - fear * 0.65
    p.jaw += glad * 0.2 + cross * 0.2 + slow * 0.05
    p.lidL += -glad * 0.05 - fear * 0.4 + cross * 0.06 + low * 0.1 + slow * 0.66
    p.lidR += -glad * 0.05 - fear * 0.4 + cross * 0.06 + low * 0.1 + slow * 0.56
    p.lowL += glad * 0.42 - fear * 0.3 + cross * 0.34 + low * 0.12 + slow * 0.1
    p.lowR += glad * 0.42 - fear * 0.3 + cross * 0.34 + low * 0.12 + slow * 0.1
    p.browL += glad * 0.55 + fear * 0.8 - cross * 0.6 + low * 0.25 + slow * 0.3
    p.browR += glad * 0.55 + fear * 0.8 - cross * 0.6 + low * 0.25 + slow * 0.1
    p.angle += -fear * 0.9 + cross * 1.15 - low * 1.1 - slow * 0.25
    p.pupil += glad * 0.22 - fear * 0.4 - cross * 0.3 + low * 0.36
    p.blush += glad * 0.45 + cross * 0.35

    p.earL += glad * 0.6 - fear * 1.15 - cross * 0.85 - low * 0.35 - slow * 0.3
    p.earR += glad * 0.6 - fear * 1.15 - cross * 0.85 - low * 0.55 - slow * 0.45
    p.earDroop += low * 0.8 + slow * 0.55 + fear * 0.2
    p.tailUp += glad * 0.9 - fear * 1.2 + cross * 0.75 - low * 0.8 - slow * 0.5
    p.tailCurl += glad * 0.3 - fear * 0.4
    p.wag += glad * 1.1 + cross * 0.12

    p.crouch += fear * 0.5 - glad * 0.1 + cross * 0.1 + low * 0.25 + slow * 0.3
    p.pitch += cross * 0.07 - fear * 0.05
    p.shiftZ += cross * 0.035 - fear * 0.055
    p.wide += cross * 0.12
    p.puff += glad * 0.35 + cross * 0.9 - low * 0.5 - fear * 0.3 - slow * 0.2
    p.bend += low * 0.1 + slow * 0.07
    p.neckP += low * 0.35 + cross * 0.3 + slow * 0.25 + fear * 0.1
    p.headP += low * 0.5 + cross * 0.22 - glad * 0.1 + slow * nod(t) + fear * 0.1
    p.headR += low * 0.12 + slow * 0.1
    p.reach += cross * 0.08 - fear * 0.14
    p.shiver += fear * 0.55 + cross * 0.12
    // Head down, eyes up: nobody can say no to that. Tired eyes just sink.
    p.gazeY += low * 0.4 - slow * 0.25
    p.gazeOn += low * 0.75 + slow * 0.4 + cross * 0.7
    p.smile += Math.max(0, Math.sin(t * 23)) * Math.max(0, Math.sin(t * 0.7)) * low * 0.2
    p.flare += glad * 0.2 + cross * 0.4 - fear * 0.35 - low * 0.3

    // Its own way of standing, whatever the day is like.
    const { bold, busy, warm, stubborn } = temper
    const shy = Math.max(0, -bold)
    const brave = Math.max(0, bold)
    p.crouch += shy * 0.24 - brave * 0.12
    p.headP += shy * 0.15 - brave * 0.12
    p.puff += brave * 0.35
    p.browL += shy * 0.25
    p.browR += shy * 0.1
    p.angle += Math.max(0, stubborn) * 0.25 + brave * 0.12 - shy * 0.35 - Math.max(0, warm) * 0.12
    p.smile += warm * 0.3
    p.earL += busy * 0.25 - shy * 0.5
    p.earR += busy * 0.25 - shy * 0.35
    p.lidL += Math.max(0, -busy) * 0.16
    p.lidR += Math.max(0, -busy) * 0.16
    p.tailUp += bold * 0.25 + busy * 0.15
    p.wag += Math.max(0, busy) * 0.2
    p.lowL += Math.max(0, -warm) * 0.14
    p.lowR += Math.max(0, -warm) * 0.14
}
