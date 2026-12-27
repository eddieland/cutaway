export function canExplore(sheetOpen: boolean, state: { overview: boolean; sailing: number }) {
    return !sheetOpen && !state.overview && !state.sailing
}
