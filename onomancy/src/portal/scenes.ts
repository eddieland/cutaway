/**
 * The curated scenes: six committed action logs, each reaching a state worth
 * looking at.
 *
 * A scene is `(seed, keyword, actions)` and nothing else, so it reproduces bit
 * for bit (AGENTS.md invariant 1) -- which is what makes a golden taken on one
 * worth committing. They live under `src/portal` rather than `test/fixtures`
 * because a client loads them by id and `src` must not import `test`.
 *
 * Scene logs are fixtures. `tools/scenes.ts` regenerates them; they move only
 * in a commit that says so, the way the golden battle log does. A red scene
 * test is not a test to fix: it means a sim or content change broke a scene's
 * premise, and the answer is to regenerate and read the diff.
 */
import { z } from 'zod'

import type { Content } from '@content/schema/index.ts'

import { actionSchema, enterTournamentActionSchema } from './save.ts'
import data from './scenes.json'
import type { Session } from './session.ts'
import { dispatch, startSession } from './session.ts'

export const SCENES_VERSION = 1

const sceneSchema = z.strictObject({
    id: z.string().min(1),
    /** What the scene is for, in a few words. Shown by the gallery. */
    title: z.string().min(1),
    /** Why this state is the one worth looking at. */
    note: z.string().min(1),
    seed: z.int(),
    keyword: z.string(),
    actions: z.array(actionSchema).readonly(),
    /** For a meet scene: the entry whose battles are the thing to look at. */
    entry: enterTournamentActionSchema.optional(),
})

const scenesFileSchema = z.strictObject({
    version: z.int().positive(),
    scenes: z.array(sceneSchema).min(1).readonly(),
})

export type Scene = z.infer<typeof sceneSchema>

/** Validated on load: a committed fixture that does not parse is a build error. */
export const SCENES: readonly Scene[] = scenesFileSchema.parse(data).scenes

export const SCENE_IDS: readonly string[] = SCENES.map((scene) => scene.id)

export function sceneById(id: string): Scene | undefined {
    return SCENES.find((scene) => scene.id === id)
}

/**
 * The session a scene replays to under `content`.
 *
 * Through `dispatch`, so a scene loaded against content it was not generated
 * from behaves exactly as a save does: the actions content no longer supports
 * are dropped, and the session is the replay of what remains.
 */
export function sceneSession(id: string, content: Content): Session | undefined {
    const scene = sceneById(id)
    if (scene === undefined) {
        return undefined
    }
    return scene.actions.reduce(dispatch, startSession(scene.seed, scene.keyword, content))
}
