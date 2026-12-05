/**
 * The git and file-system half of `--since`: what changed since a ref, handed to `affected.ts` to turn into
 * exhibits. Uncommitted and untracked files count as changed, so it works before a commit as well as in CI.
 */
import { execFileSync } from 'node:child_process'
import { globSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

import { CATALOG_FILE, LOCK_FILE, SHOTS_FILE, changedKeys, selectAffected, thirdPartyChanged } from './affected.ts'

export interface Affected {
    readonly exhibits: ReadonlySet<string> | 'all'
    /** Whether the gallery check should run: the gallery's own code changed, or a card in the catalog did. */
    readonly gallery: boolean
    readonly reasons: readonly string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

/** The `field` of each entry of a module's exported list, by importing the file. `null` if it cannot be read. */
async function entriesOf(file: string, exported: string): Promise<readonly unknown[] | null> {
    try {
        const module: unknown = await import(pathToFileURL(file).href)
        const list = isRecord(module) ? module[exported] : undefined
        return Array.isArray(list) ? list : null
    } catch {
        return null
    }
}

export async function affectedSince(root: string, ref: string, exhibits: readonly string[]): Promise<Affected> {
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8' })
    const base = git('merge-base', ref, 'HEAD').trim()
    const changed = [
        ...git('diff', '--name-only', '--no-renames', base).split('\n'),
        ...git('ls-files', '--others', '--exclude-standard').split('\n'),
    ].filter((file) => file !== '')

    const sources = new Map<string, string>()
    const files = globSync('{packages,exhibits,apps,tools}/*/src/**/*.{ts,css}', { cwd: root })
    await Promise.all(
        files.map(async (file) => {
            const path = file.replaceAll('\\', '/')
            sources.set(path, await readFile(`${root}${path}`, 'utf8'))
        }),
    )
    const selection = selectAffected(changed, exhibits, sources)
    if (selection.exhibits === 'all') {
        return { exhibits: 'all', gallery: true, reasons: selection.reasons }
    }
    const selected = new Set(selection.exhibits)
    const reasons = [...selection.reasons]

    /** The file as it was at the base, or '' if it was not there. */
    const before = (file: string): string => {
        try {
            return git('show', `${base}:${file}`)
        } catch {
            return ''
        }
    }
    if (changed.includes(LOCK_FILE) && thirdPartyChanged(before(LOCK_FILE), await readFile(root + LOCK_FILE, 'utf8'))) {
        return { exhibits: 'all', gallery: true, reasons: [`${LOCK_FILE}: an installed package changed`] }
    }

    // The two lists are compared entry by entry, by importing the old file from a scratch folder.
    const scratch = await mkdtemp(`${tmpdir()}/cutaway-since-`)
    let { gallery } = selection
    try {
        for (const [file, exported, key] of [
            [SHOTS_FILE, 'SHOTS', 'exhibit'],
            [CATALOG_FILE, 'CATALOG', 'id'],
        ] as const) {
            if (!changed.includes(file)) {
                continue
            }
            const old = `${scratch}/${exported}.ts`
            // oxlint-disable-next-line no-await-in-loop -- two small files, one after the other
            await writeFile(old, before(file) || `export const ${exported} = []\n`)
            // oxlint-disable-next-line no-await-in-loop -- as above
            const [was, now] = await Promise.all([entriesOf(old, exported), entriesOf(root + file, exported)])
            if (was === null || now === null) {
                return { exhibits: 'all', gallery: true, reasons: [`${file}: could not be compared with the base`] }
            }
            const keys = changedKeys(was, now, (entry) => (isRecord(entry) ? String(entry[key]) : ''))
            gallery ||= file === CATALOG_FILE && keys.length > 0
            const known = keys.filter((id) => exhibits.includes(id))
            if (known.length > 0) {
                reasons.push(`${file}: ${known.join(', ')}`)
            }
            for (const id of known) {
                selected.add(id)
            }
        }
    } finally {
        await rm(scratch, { recursive: true })
    }
    return { exhibits: selected, gallery, reasons }
}
