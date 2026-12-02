/**
 * The written pieces, one per wing, as Markdown in `pieces/` (drawn by shell's `createArticle`). Each is its own
 * small chunk, fetched when someone opens it.
 */
const LOADERS = import.meta.glob<string>('./pieces/*.md', { query: '?raw', import: 'default' })

/** The piece for a wing, or undefined if it has none yet. */
export function pieceLoader(wing: string): (() => Promise<string>) | undefined {
    return LOADERS[`./pieces/${wing}.md`]
}
