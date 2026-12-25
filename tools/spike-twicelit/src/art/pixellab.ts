/**
 * PixelLab's own API, version 2, as its pages describe it (https://api.pixellab.ai/v2/openapi.json, read on
 * 2026-12-25). Only the four calls the plan uses.
 *
 * The key: in this project's cloud environment it is a network secret for `api.pixellab.ai`, which the proxy puts into
 * the request on its way out, so this program never sees it. Anywhere else, `PIXELLAB_KEY` holds it.
 */
import { setTimeout as wait } from 'node:timers/promises'

const API = 'https://api.pixellab.ai/v2'
const POLL_MS = 5000
const MOST_POLLS = 120
/** Too many at once, or a machine that is busy: worth asking again. */
const AGAIN = new Set([429, 502, 503, 529])

export type Json = Readonly<Record<string, unknown>>

export class Refused extends Error {
    readonly status: number

    constructor(status: number, text: string) {
        super(`PixelLab answered ${status}: ${text}`)
        this.status = status
    }
}

export function isJson(it: unknown): it is Json {
    return typeof it === 'object' && it !== null && !Array.isArray(it)
}

export async function ask(path: string, body?: Json, tries = 5): Promise<Json> {
    const answer = await fetch(`${API}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
            authorization: `Bearer ${process.env['PIXELLAB_KEY'] ?? 'set-by-the-environment'}`,
            'content-type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (AGAIN.has(answer.status) && tries > 1) {
        await wait(POLL_MS)
        return ask(path, body, tries - 1)
    }
    const text = await answer.text()
    if (!answer.ok) {
        throw new Refused(answer.status, text.slice(0, 400))
    }
    const said: unknown = JSON.parse(text)
    return isJson(said) ? said : {}
}

/** Generations while a plan has some left, dollars after that. */
export interface Cost {
    readonly generations: number
    readonly usd: number
}

/** What a call cost, by the first of its answers that says so. */
export function costOf(...answers: readonly Json[]): Cost {
    for (const { usage } of answers) {
        if (isJson(usage)) {
            const cost = { generations: Number(usage['generations'] ?? 0), usd: Number(usage['usd'] ?? 0) }
            if (cost.generations + cost.usd > 0) {
                return cost
            }
        }
    }
    return { generations: 0, usd: 0 }
}

/** Wait for a job that runs in the background. */
export async function finish(started: Json): Promise<Json> {
    const id = String(started['background_job_id'])
    for (let i = 0; i < MOST_POLLS; i++) {
        // oxlint-disable-next-line no-await-in-loop -- waiting is the point
        const job = await ask(`/background-jobs/${id}`)
        if (job['status'] === 'completed') {
            return job
        }
        if (job['status'] === 'failed') {
            throw new Error(`The job failed: ${JSON.stringify(job['last_response'])}`)
        }
        // oxlint-disable-next-line no-await-in-loop -- as above
        await wait(POLL_MS)
    }
    throw new Error(`Job ${id} is still not done. Its pictures may be on the website.`)
}

/** What is left, with the name of the plan, for the person who pays. */
export async function balance(): Promise<{ left: number; usd: number; plan: string }> {
    const { subscription, credits } = await ask('/balance')
    const it = isJson(subscription) ? subscription : {}
    const plan = it['plan'] ?? it['status']
    const usd = isJson(credits) ? Number(credits['usd'] ?? 0) : 0
    return { left: Number(it['generations'] ?? 0), usd, plan: typeof plan === 'string' ? plan : 'none' }
}
