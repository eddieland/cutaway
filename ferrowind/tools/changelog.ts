// What changed for a player, for the shift log on the title and pause screens (src/game/hud/shiftlog.ts). build.ts
// puts it in the page as a constant, so the single file still makes no network request.
//
// The words are the titles of the pull requests merged to main, read from git. changelog.json says it better where a
// title does not speak to a player, by pull request number, and null leaves one out; it also holds the few commits from
// before there were pull requests, by the first seven letters of their hash. No hash ever reaches the page.
//
// Vercel clones only the last commits. This repo is public, so the build fetches the rest; if that fails the log is
// what the clone has. A build with no git has an empty log, and then the menu has no way to one.

import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'

import type { Change } from '../src/game/hud/shiftlog.ts'

const REPO = 'https://github.com/eddieland/ferrowind.git'

/** By pull request number or short hash: what to say of it, or null to leave it out. */
export type Overrides = Record<string, string | null>

const UNSEEN =
    /^(?:(?:build|chore|ci|deps?|docs?|lint|refactor|style|tests?|wip)(?:\([^)]*\))?!?:|(?:bump \S+ (?:from|to)|merge (?:branch|pull)|revert "|initial commit))/i
/** Prefixes that say what kind of change it is, which the words after them say better. */
const KIND = /^(?:feat|feature|fix|perf|ui)(?:\([^)]*\))?!?:\s*/i

/** A pull request's title as a player reads it, or null when it is not for them. */
export function wordsOf(title: string): string | null {
    const bare = title.replace(/(?:\s*\(#\d+\))+$/, '').trim()
    if (UNSEEN.test(bare)) return null
    const words = bare.replace(KIND, '').trim()
    return words === '' ? null : words.charAt(0).toUpperCase() + words.slice(1)
}

/** The changes in `git log --format=%H%x1f%cI%x1f%s`, newest first. */
export function changesIn(log: string, overrides: Overrides): Change[] {
    const changes: Change[] = []
    for (const line of log.split('\n')) {
        const [hash, at, title] = line.split('\x1f')
        if (title === undefined) continue
        // A squash merge's title ends in its number. Any other commit is a branch at work, unless it is named.
        const pr = /\(#(\d+)\)$/.exec(title)?.[1]
        const key = pr ?? hash.slice(0, 7)
        const text = Object.hasOwn(overrides, key) ? overrides[key] : pr === undefined ? null : wordsOf(title)
        if (text !== null) changes.push({ at: new Date(at).toISOString(), text })
    }
    // Stable, so commits made in the same second keep git's order.
    return changes.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

export function readChanges(root: string): Change[] {
    const git = (args: string[], timeout = 10_000): string =>
        execFileSync('git', args, {
            cwd: root,
            encoding: 'utf8',
            timeout,
            stdio: ['ignore', 'pipe', 'ignore'],
            // Never wait on a password prompt in a build.
            env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        })
    // Outside the try: a mistake in the file fails the build, and is not taken for a build without git.
    const overrides = JSON.parse(fs.readFileSync(path.join(root, 'tools/changelog.json'), 'utf8')) as Overrides
    try {
        if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
            try {
                // This build's own commit, not main: a pull request's would stay cut off from its parents.
                git(['fetch', '--unshallow', '--quiet', '--no-tags', REPO, git(['rev-parse', 'HEAD']).trim()], 30_000)
            } catch {
                // Keep what the clone has.
            }
        }
        return changesIn(git(['log', '--no-merges', '--format=%H%x1f%cI%x1f%s']), overrides)
    } catch {
        return []
    }
}
