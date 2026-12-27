// Realgameplay shell/saved, with the bounds check also on the game's own reads.
export function record(key: string, limit: number) {
    const valid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= limit
    let best = 0
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '0')
        if (valid(saved)) {
            best = saved
        }
    } catch {
        // Storage itself can throw in an embedded page.
    }
    return {
        get best() {
            return best
        },
        offer(n: number) {
            if (!valid(n) || n <= best) {
                return
            }
            best = n
            try {
                localStorage.setItem(key, JSON.stringify(best))
            } catch {
                /* Session record survives a failed write. */
            }
        },
    }
}
