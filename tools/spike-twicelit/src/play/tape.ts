/** A game as text: which keys, for how many frames, over and over. */
const SIGNS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_.!*()~;:@,/?+[]{}|'

/** `0a1b...`: a number of frames in base 10, then one sign for the keys. */
export function pack(keys: Uint8Array): string {
    const kinds = [...new Set(keys)]
    const parts: string[] = [kinds.join(' '), '=']
    let from = 0
    for (let i = 1; i <= keys.length; i++) {
        if (keys[i] !== keys[from]) {
            parts.push(i - from === 1 ? '' : String(i - from), SIGNS[kinds.indexOf(keys[from] ?? 0)] ?? '')
            from = i
        }
    }
    return parts.join('')
}

export function unpack(text: string): Uint8Array {
    const [head = '', body = ''] = text.split('=')
    const kinds = head.split(' ').map(Number)
    const keys: number[] = []
    for (const [, count = '', sign = ''] of body.matchAll(/(\d*)(\D)/gu)) {
        const key = kinds[SIGNS.indexOf(sign)] ?? 0
        for (let i = 0; i < (count === '' ? 1 : Number(count)); i++) {
            keys.push(key)
        }
    }
    return Uint8Array.from(keys)
}
