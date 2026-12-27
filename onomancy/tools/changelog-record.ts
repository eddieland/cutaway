/**
 * Keeps `changelog.json`, the changes that a build on Vercel can no longer see in git (`changelog.ts`).
 *
 *     pnpm changelog          adds each merged pull request that the file does not have, in the words of its title.
 *                             Read what it adds. It goes on a public page. Change a line, or make it `null`.
 *     pnpm changelog check    fails when the file is too far behind, or says something that a public page must not
 */
import { writeFileSync } from 'node:fs'

import { allowedBehind, isPublic, mergedInGit, readRecord, RECORD, wordsOf } from './changelog.ts'

const record = readRecord()
const missing = mergedInGit().filter(({ pr }) => record[pr]?.at === undefined)
const said = ({ pr, title }: (typeof missing)[number]): string | null => (record[pr] ?? { say: wordsOf(title) }).say
const tell = (line: string): void => {
    process.stdout.write(`${line}\n`)
}

if (process.argv[2] === 'check') {
    for (const merged of missing) {
        tell(`${merged.pr} will say: ${said(merged) ?? `nothing (${merged.title})`}`)
    }
    for (const [pr, { say }] of Object.entries(record)) {
        if (say !== null && !isPublic(say)) {
            tell(`${pr} names a person, or holds a link or a hash: ${say}`)
            process.exitCode = 1
        }
    }
    const allowed = allowedBehind(process.env['GITHUB_REF'])
    tell(`changelog.json is ${String(missing.length)} behind. ${String(allowed)} are allowed.`)
    if (missing.length > allowed) {
        tell('Run `pnpm changelog`, read what it adds, and commit it.')
        process.exitCode = 1
    }
} else {
    for (const merged of missing) {
        const say = said(merged)
        record[merged.pr] = { at: merged.at, say }
        tell(`${merged.pr} ${say ?? `left out: ${merged.title}`}`)
    }
    // Newest first. JSON puts keys that look like numbers in rising order, so this writes each line itself.
    const lines = Object.entries(record)
        .toSorted(([a], [b]) => Number(b) - Number(a))
        .map(([pr, entry]) => `    ${JSON.stringify(pr)}: ${JSON.stringify(entry)}`)
    writeFileSync(RECORD, `{\n${lines.join(',\n')}\n}\n`)
}
