// The Vite plugin that writes what changed for a player: `/changelog.json`, which the launcher loads
// when its starburst is pressed (updates.ts), and `__NEWEST__`, when the newest change was made, for
// the dot on it. The words are the titles of the pull requests merged to main, read from git.
//
// `overrides.json`, by pull request number, says it better where a title does not speak to a player,
// and `null` leaves one out. Work a player never sees is left out by its title (`wordsOf`).
//
// Vercel and CI clone only the last commits. This repo is public, so the build fetches the rest; if
// that fails the log is what the clone has. A build with no git has no log, and no starburst.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Plugin } from 'vite'

const REPO = 'https://github.com/eddieland/realgameplay.git'

export interface Change {
  /** When it merged, ISO 8601 in UTC, so two compare as text. */
  at: string
  text: string
}

/** By pull request number: what to say of it, or null to leave it out. */
export type Overrides = Record<string, string | null>

const UNSEEN = /^(?:(?:build|chore|ci|deps?|docs?|lint|refactor|style|tests?|wip)(?:\([^)]*\))?!?:|(?:bump \S+ (?:from|to)|merge (?:branch|pull)|revert "|initial commit))/i
/** Prefixes that say what kind of change it is, which the words after them say better. */
const KIND = /^(?:feat|feature|fix|perf|ui)(?:\([^)]*\))?!?:\s*/i

/** A pull request's title as a player reads it, or null when it is not for them. */
export function wordsOf(title: string): string | null {
  const bare = title.replace(/(?:\s*\(#\d+\))+$/, '').trim()
  if (UNSEEN.test(bare)) return null
  const words = bare.replace(KIND, '').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : null
}

/** The changes in `git log --format=%cI%x1f%s`, newest first. */
export function changesIn(log: string, overrides: Overrides): Change[] {
  return log
    .split('\n')
    .flatMap((line) => {
      const [at = '', title = ''] = line.split('\x1f')
      // A squash merge's title ends in its number. Anything else is a branch at work.
      const pr = title.match(/\(#(\d+)\)$/)?.[1]
      if (!pr) return []
      const text = pr in overrides ? overrides[pr] : wordsOf(title)
      return text ? [{ at: new Date(at).toISOString(), text }] : []
    })
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

function readChanges(root: string): Change[] {
  const git = (args: string[], timeout = 10_000) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'ignore'],
      // Never wait on a password prompt in a build.
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    })
  // Outside the try: a mistake in the file fails the build, and is not taken for a build without git.
  const overrides = JSON.parse(readFileSync(join(root, 'src/changelog/overrides.json'), 'utf8')) as Overrides
  try {
    if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
      try {
        // This build's own commit, not main: a pull request's would stay cut off from its parents.
        git(['fetch', '--unshallow', '--quiet', '--no-tags', REPO, git(['rev-parse', 'HEAD']).trim()], 30_000)
      } catch {
        // Keep what the clone has.
      }
    }
    return changesIn(git(['log', '--no-merges', '--format=%cI%x1f%s']), overrides)
  } catch {
    return []
  }
}

export function changelog(root: string): Plugin {
  const changes = readChanges(root)
  const body = JSON.stringify(changes)
  return {
    name: 'changelog',
    config: () => ({ define: { __NEWEST__: JSON.stringify(changes[0]?.at ?? '') } }),
    configureServer(server) {
      server.middlewares.use('/changelog.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(body)
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'changelog.json', source: body })
    },
  }
}
