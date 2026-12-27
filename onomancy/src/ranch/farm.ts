/**
 * What the pictures need to know about the farm's past: how the line looks, and who coaches. The sim keeps no life
 * after it ends, so this walks the log.
 */
import type { Content } from '@content/schema/index.ts'
import type { Session } from '@portal/index.ts'
import { generations, initialState } from '@sim/index.ts'
import type { Looks } from '@stage/looks/looks.ts'

import { looksOf } from './animal.ts'

export interface Family {
    /** The creature the farm has now. */
    now: Looks
    /** The coaches, in roster order. */
    coaches: { keyword: string; looks: Looks }[]
}

export function familyOf(session: Session, content: Content): Family {
    const limit = content.tuning.shrine.temper.spread
    const lives = generations(initialState(session.seed, session.keyword, content), session.actions, content)
    const ends = session.actions.flatMap((action) => (action.type === 'succeed' ? [action] : []))
    const coaches: Family['coaches'] = []
    let now = looksOf(lives[0]?.creature.origin ?? session.state.creature.origin, limit)
    for (const [index, end] of ends.entries()) {
        const keyword = lives[index]?.creature.origin.keyword ?? ''
        if (end.legacy === 'coach') {
            coaches[end.replace ?? coaches.length] = { keyword, looks: now }
        }
        const next = lives[index + 1]?.creature.origin ?? session.state.creature.origin
        now = looksOf(next, limit, end.legacy === 'offspring' ? now : null)
    }
    return { now, coaches }
}
