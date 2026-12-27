/** The rancher: who she is, how her face goes, and every word she says. `lead.json` holds all of it. */
import type { Face } from '@stage/creature/body.ts'
import type { FolkActionId } from '@stage/creature/types.ts'
import { completeLooks } from '@stage/looks/looks.ts'
import type { LooksInput } from '@stage/looks/looks.ts'

import raw from './lead.json' with { type: 'json' }

/** The bars over the choices of a month. */
export type MeterId = 'fatigue' | 'stress' | 'fullness' | 'spirits' | 'bond'
export type FaceId = keyof typeof raw.faces
export type LessonId = keyof typeof raw.lessons
/** `goodbye` is the whole first goodbye, `hand` is the first touch, and `day` is the first day. They have their own lines. */
export type RemarkId = keyof typeof raw.remarks | 'goodbye' | 'hand' | 'day'

export interface Line {
    face: FaceId
    act: FolkActionId
    /** At most two lines on a phone. A word in capitals from `BLANKS` is filled in. A lesson has at most two sentences. */
    says: string
}
export interface Lesson extends Line {
    /** Its page in the book. */
    title: string
    /** The bars that this lesson explains. A new player sees them from here on. */
    bars?: MeterId[]
}
export interface Lead {
    name: string
    looks: LooksInput
    faces: Record<FaceId, Partial<Pick<Face, 'lidUpper' | 'lidLower' | 'smile' | 'browRaise' | 'browAngle'>>>
    gate: Line[]
    /** To a player who has a farm, and whom she has not met. */
    met: Line
    back: Line[]
    /** The first day with the first creature. */
    day: {
        hand: Line
        /** What it makes of a hand. Its temperament chooses. */
        handed: Record<keyof typeof raw.day.handed, string>
        outing: Line
        supper: Line
        page: Line
        /** What she writes about the day (`diary.ts`). */
        wrote: Record<keyof typeof raw.day.wrote, string>
        habits: Record<string, string>
    }
    lessons: Record<LessonId, Lesson>
    /** Said once, and not a page of the book. */
    remarks: Record<keyof typeof raw.remarks, Line>
    /** Small talk, for a month with nothing to explain. Each one once. */
    chat: Line[]
    goodbye: {
        sit: Line
        memories: Record<'won' | 'loves' | 'habit' | 'plain', Line>
        word: Line
        jar: Line
        title: Line
    }
}

// The test checks the acts, the faces, and the length of each line.
export const lead = raw as unknown as Lead
export const leadLooks = completeLooks(lead.looks)

const BLANKS = ['NAME', 'OTHER', 'FOOD', 'MEET', 'WORD', 'HABIT', 'WHY', 'THING'] as const
export type Blanks = Partial<Record<(typeof BLANKS)[number], string>>
const ANY_BLANK = new RegExp(String.raw`\b(?:${BLANKS.join('|')})\b`, 'gu')

export function fill(says: string, blanks: Blanks): string {
    return says.replaceAll(ANY_BLANK, (blank) => blanks[blank as keyof Blanks] ?? '')
}
