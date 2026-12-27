/** The prints in the rancher's book. They are not a part of the farm, and the farm goes on without them. */
import { readAlbum, writeAlbum } from './storage.ts'

export interface Print {
    url: string
    name: string
    line: string
}

/** Each print is less than 80 kB of text, so this many are far from what a browser keeps for one site. */
const MOST = 12

function isPrint(value: unknown): value is Print {
    const print = value as Partial<Print> | null
    return (
        typeof print?.url === 'string' &&
        print.url.startsWith('data:image/') &&
        typeof print.name === 'string' &&
        typeof print.line === 'string'
    )
}

/** Newest first. */
export function prints(): Print[] {
    const list = readAlbum()
    return Array.isArray(list) ? list.filter((print) => isPrint(print)) : []
}

/** Puts one in front. The oldest ones go when there is no room, in the book or in the browser. */
export function keepPrint(print: Print): void {
    const list = [print, ...prints()].slice(0, MOST)
    while (list.length > 0 && !writeAlbum(list)) {
        list.pop()
    }
}
