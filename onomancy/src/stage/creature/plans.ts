import type { Looks, PlanId } from '../looks/looks.ts'
import type { Build, Frame, Life } from './frame.ts'
import { FACE, v3, vary } from './frame.ts'
import type { Plan } from './plan.ts'
import { dawdle } from './plans/dawdle.ts'
import { drift } from './plans/drift.ts'
import { flutter } from './plans/flutter.ts'
import { folk } from './plans/folk.ts'
import { gawp } from './plans/gawp.ts'
import { inch } from './plans/inch.ts'
import { lodge } from './plans/lodge.ts'
import { loom } from './plans/loom.ts'
import { lump } from './plans/lump.ts'
import { simmer } from './plans/simmer.ts'
import { skulk } from './plans/skulk.ts'
import { spindle } from './plans/spindle.ts'
import { sprout } from './plans/sprout.ts'
import { stilt } from './plans/stilt.ts'
import { toll } from './plans/toll.ts'
import { trundle } from './plans/trundle.ts'
import { tumble } from './plans/tumble.ts'

/** Every way to be put together. */
export const PLAN: Record<PlanId, Plan> = {
    trundle,
    stilt,
    dawdle,
    gawp,
    skulk,
    drift,
    lump,
    folk,
    tumble,
    inch,
    flutter,
    lodge,
    sprout,
    loom,
    spindle,
    simmer,
    toll,
}

export function buildFrame(looks: Looks, life: Life, b: Build): Frame {
    const { shape, plan } = looks
    const { baby, girth } = life
    const { build, figure } = PLAN[plan]
    const bones = build({
        looks,
        life,
        b,
        root: b.joint('root', -1, v3(0, 0, 0)),
        fat: 1 + (girth > 0 ? 0.16 : 0.13) * girth,
        paunch: (1 + (girth > 0 ? 0.24 : 0.16) * girth) * vary(shape.belly, 0.24),
        lean: 1 + girth * (girth < 0 ? 0.1 : 0.08),
        bigHead: vary(shape.head, 0.34) * (1 + baby * 0.58),
        stubby: 1 - baby * 0.4,
    })
    return { ...bones, figure: { ...figure, face: { ...FACE, ...figure.face } } }
}
