/**
 * Which exhibits a change can reach, so a pull request captures those and not all of them (D86).
 *
 * The answer comes from the imports, read as text. An exhibit is affected by a file under its own folder, and by a
 * shared file its code imports, directly or through other files. Packages export through one `index.ts`, so an
 * import from a package follows only the names it asks for: an exhibit that never imports `siege` is not touched by
 * a change to `siege.ts`. A file the app's boot, the bake or this harness imports reaches every exhibit, and so does
 * a file this module does not recognize: when in doubt, capture everything.
 */

/** One import or re-export: where it points, and the names it asks for (`null` is the whole module). */
interface ImportEdge {
    readonly specifier: string
    readonly names: readonly string[] | null
}

/** Repository paths to file text, for every source file the selection may walk. */
export type Sources = ReadonlyMap<string, string>

export interface Selection {
    /** Exhibit ids, or `all`. */
    readonly exhibits: ReadonlySet<string> | 'all'
    /** Whether the gallery's own pages changed, so its check should run. Always true with `all`. */
    readonly gallery: boolean
    /** Why, one line per changed file that selected something, for the log. */
    readonly reasons: readonly string[]
}

/** What reaches every exhibit when it changes: the app's boot, the bake that makes their assets, this harness. */
const ROOTS = ['apps/lab/src/main.ts', 'tools/bake/src/bake.ts', 'tools/capture/src/capture.ts']

/**
 * Files whose change is compared entry by entry (`changedKeys`) by the caller, and the lockfile, which it reads
 * with `thirdPartyChanged`. Each is touched by every new exhibit, so none may mean "everything".
 */
export const SHOTS_FILE = 'tools/capture/src/shots.ts'
export const CATALOG_FILE = 'packages/kit/src/catalog.ts'
export const LOCK_FILE = 'package-lock.json'
const COMPARED = new Set([SHOTS_FILE, CATALOG_FILE, LOCK_FILE])

/**
 * The app's own files beside its boot: the gallery's words and pieces, the registry, the device pass. They draw the
 * gallery, not an exhibit. A line the registry gains for a new exhibit is tested by that exhibit's own shots.
 */
const GALLERY = /^apps\/lab\/src\/(?!main\.ts$)/u

/** Changes that cannot alter what a shot draws or counts. */
const NO_EFFECT: readonly RegExp[] = [
    /\.md$/u,
    /\.test\.ts$/u,
    /^(docs|\.claude|\.githooks|research_notes|reports)\//u,
    /^(LICENSE|\.gitignore|\.editorconfig|\.editorconfig-checker\.json|\.rumdl\.toml|vercel\.json)$/u,
    /^\.ox(lint|fmt)rc/u,
    /^apps\/lab\/(package\.json|spike-[^/]+)$/u,
    /^apps\/lab\/public\/(thumbs|clips)\//u,
    /^apps\/lab\/public\/[^/]+$/u,
    /^tools\/(journeys|spike-[^/]+)\//u,
    /^tools\/capture\/src\/(pass|clips|og|mp4)\.ts$/u,
]

/** Source folders: a TypeScript file here that nothing imports reaches no exhibit. */
const SOURCE = /^(packages\/[^/]+\/src|apps\/lab\/src|tools\/(bake|capture)\/src)\/.*\.ts$/u

/** A named import or re-export, or any other way a file names another: `from`, `import()`, `import ''`, a URL. */
const STATEMENT = new RegExp(
    String.raw`(?:\b(?:import|export)\s+(type\s+)?\{([^}]*)\}\s*from\s*` +
        String.raw`|\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|new URL\(\s*)'([^']+)'`,
    'gu',
)

/** The imports and re-exports of one file. Type-only ones are left out: they are gone before the code runs. */
function edgesOf(text: string, reexports: boolean): ImportEdge[] {
    const edges: ImportEdge[] = []
    for (const match of text.matchAll(STATEMENT)) {
        const [, typeOnly, list, specifier = ''] = match
        if (typeOnly !== undefined) {
            continue
        }
        if (list === undefined) {
            edges.push({ specifier, names: null })
            continue
        }
        const names: string[] = []
        for (const item of list.split(',')) {
            const words = item.trim().split(/\s+/u)
            if (words[0] === '' || words[0] === 'type') {
                continue
            }
            // `a as b` imports `a` and re-exports as `b`.
            names.push((reexports ? words.at(-1) : words[0]) ?? '')
        }
        if (names.length > 0) {
            edges.push({ specifier, names })
        }
    }
    return edges
}

function join(from: string, relative: string): string {
    const parts = from.split('/').slice(0, -1)
    for (const part of relative.split('/')) {
        if (part === '..') {
            parts.pop()
        } else if (part !== '.') {
            parts.push(part)
        }
    }
    return parts.join('/')
}

/** `@cutaway/core` to `packages/core/src`, `@cutaway/exhibit-flow` to `exhibits/flow/src`. */
function packageSrc(name: string): string {
    return name.startsWith('exhibit-') ? `exhibits/${name.slice('exhibit-'.length)}/src` : `packages/${name}/src`
}

/** Walks imports over `sources`. */
class Graph {
    readonly sources: Sources
    readonly barrels = new Map<string, Map<string, ImportEdge>>()

    constructor(sources: Sources) {
        this.sources = sources
    }

    /** The files an import lands on. A name asked of a package's index lands on the file the index takes it from. */
    resolve(from: string, edge: ImportEdge, into: string[]): void {
        const { specifier, names } = edge
        if (specifier.startsWith('.')) {
            into.push(join(from, specifier))
            return
        }
        const match = /^@cutaway\/([^/]+)(?:\/(.+))?$/u.exec(specifier)
        if (match === null) {
            return
        }
        const [, name = '', subpath] = match
        if (subpath !== undefined) {
            into.push(`${packageSrc(name)}/${subpath}`)
            return
        }
        const index = `${packageSrc(name)}/index.ts`
        const barrel = this.barrel(index)
        for (const wanted of names ?? barrel.keys()) {
            const source = barrel.get(wanted)
            if (source === undefined) {
                // Not a re-export: the index itself defines it, or this module misread it. Take the index whole.
                into.push(index)
            } else {
                this.resolve(index, source, into)
            }
        }
        if (names === null) {
            into.push(index)
        }
    }

    /** An index's exported names, each with the import that would fetch it from where it is defined. */
    barrel(index: string): Map<string, ImportEdge> {
        let barrel = this.barrels.get(index)
        if (barrel === undefined) {
            barrel = new Map()
            for (const edge of edgesOf(this.sources.get(index) ?? '', true)) {
                for (const name of edge.names ?? []) {
                    barrel.set(name, { specifier: edge.specifier, names: [name] })
                }
            }
            this.barrels.set(index, barrel)
        }
        return barrel
    }

    /** Every file reachable from `entry`. `follow` can refuse an import, given the file it is in. */
    closure(entry: string, follow: (file: string, specifier: string) => boolean): Set<string> {
        const seen = new Set([entry])
        const queue = [entry]
        const found: string[] = []
        for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
            for (const edge of edgesOf(this.sources.get(file) ?? '', false)) {
                if (!follow(file, edge.specifier)) {
                    continue
                }
                found.length = 0
                this.resolve(file, edge, found)
                for (const next of found) {
                    if (!seen.has(next)) {
                        seen.add(next)
                        queue.push(next)
                    }
                }
            }
        }
        return seen
    }
}

/**
 * What to follow from a root. Packages only: the boot's neighbors are the gallery's (`GALLERY`), and one of them
 * lists every exhibit, which would make each exhibit's files reach all the others.
 */
function shared(file: string, specifier: string): boolean {
    return (
        !specifier.startsWith('@cutaway/exhibit-') &&
        !(specifier.startsWith('.') && GALLERY.test(join(file, specifier)))
    )
}

/**
 * The exhibits that `changed` files can reach. `exhibits` is every exhibit id; `sources` holds the text of every
 * TypeScript file under a `src/` folder, as it is now.
 */
export function selectAffected(changed: readonly string[], exhibits: readonly string[], sources: Sources): Selection {
    const graph = new Graph(sources)
    const everything = new Set<string>()
    for (const root of ROOTS) {
        for (const file of graph.closure(root, shared)) {
            everything.add(file)
        }
    }
    const reach = new Map<string, Set<string>>()
    for (const id of exhibits) {
        reach.set(
            id,
            graph.closure(`exhibits/${id}/src/index.ts`, () => true),
        )
    }

    const selected = new Set<string>()
    const reasons: string[] = []
    let gallery = false
    for (const file of changed) {
        if (COMPARED.has(file) || NO_EFFECT.some((pattern) => pattern.test(file))) {
            continue
        }
        const own = /^exhibits\/([^/]+)\//u.exec(file)?.[1]
        if (own !== undefined) {
            // A deleted exhibit's folder is still in the change, but there is nothing left to capture.
            if (exhibits.includes(own)) {
                selected.add(own)
                reasons.push(`${file}: ${own}`)
            }
            continue
        }
        if (GALLERY.test(file)) {
            gallery = true
            reasons.push(`${file}: the gallery`)
            continue
        }
        if (everything.has(file)) {
            return { exhibits: 'all', gallery: true, reasons: [`${file}: every exhibit loads it`] }
        }
        const users = exhibits.filter((id) => reach.get(id)?.has(file) === true)
        if (users.length === 0 && !SOURCE.test(file)) {
            return { exhibits: 'all', gallery: true, reasons: [`${file}: not a file the selection knows`] }
        }
        if (users.length > 0) {
            reasons.push(`${file}: ${users.join(', ')}`)
        }
        for (const id of users) {
            selected.add(id)
        }
    }
    return { exhibits: selected, gallery, reasons }
}

/**
 * The keys whose entries differ between two lists, comparing each key's entries as JSON: the exhibits whose shots
 * changed in `shots.ts`, or whose card changed in the catalog. Entries that were added or removed count.
 */
export function changedKeys<T>(before: readonly T[], after: readonly T[], keyOf: (entry: T) => string): string[] {
    const group = (entries: readonly T[]): Map<string, string> => {
        const groups = new Map<string, string>()
        for (const entry of entries) {
            const key = keyOf(entry)
            groups.set(key, `${groups.get(key) ?? ''}${JSON.stringify(entry)}\n`)
        }
        return groups
    }
    const old = group(before)
    const now = group(after)
    return [...new Set([...old.keys(), ...now.keys()])].filter((key) => old.get(key) !== now.get(key))
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

/** The installed third-party packages of a lockfile, as one comparable string. Workspace entries are left out. */
function thirdParty(lockText: string): string {
    const lock: unknown = JSON.parse(lockText)
    const packages = isRecord(lock) && isRecord(lock['packages']) ? lock['packages'] : {}
    const kept: string[] = []
    for (const [path, entry] of Object.entries(packages)) {
        if (path.includes('node_modules/') && !(isRecord(entry) && entry['link'] === true)) {
            kept.push(`${path} ${JSON.stringify(entry)}`)
        }
    }
    return kept.toSorted().join('\n')
}

/**
 * Whether two lockfiles install different third-party code. A new exhibit adds a workspace to the lockfile and
 * changes nothing that is installed; a new version of three changes what every exhibit runs on.
 */
export function thirdPartyChanged(lockBefore: string, lockAfter: string): boolean {
    return thirdParty(lockBefore) !== thirdParty(lockAfter)
}

/**
 * Split `exhibits` into `count` groups of about the same weight, for jobs that run side by side. An exhibit's
 * shots stay together, because one shot may be compared with an earlier one. The same input always gives the
 * same groups: heaviest first, each into the lightest group so far.
 */
export function shard(exhibits: readonly string[], weightOf: (exhibit: string) => number, count: number): string[][] {
    const groups: string[][] = Array.from({ length: count }, () => [])
    const weights = groups.map(() => 0)
    const heaviestFirst = exhibits.toSorted((a, b) => weightOf(b) - weightOf(a) || a.localeCompare(b))
    for (const exhibit of heaviestFirst) {
        const lightest = weights.indexOf(Math.min(...weights))
        groups[lightest]?.push(exhibit)
        weights[lightest] = (weights[lightest] ?? 0) + weightOf(exhibit)
    }
    return groups
}
