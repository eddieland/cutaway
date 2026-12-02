/**
 * The written pieces, one per wing, as Markdown in `pieces/` (drawn by shell's `createArticle`). Each is its own
 * small chunk, fetched when someone opens it. A piece is a draft until the human has edited it and changed its
 * status here.
 */
const LOADERS = import.meta.glob<string>('./pieces/*.md', { query: '?raw', import: 'default' })

export const PIECE_STATUS = 'Draft'

/** The piece for a wing, or undefined if it has none yet. */
export function pieceLoader(wing: string): (() => Promise<string>) | undefined {
    return LOADERS[`./pieces/${wing}.md`]
}
