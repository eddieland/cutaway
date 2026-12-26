// Ten corner-cut capitals drawn on a 30 by 44 grid. Fill the counters with even-odd winding.
const letters: Record<string, string> = {
    A: 'M0 44 5 0H25L30 44H20L19 35H11L10 44ZM12 26H18L16 9H14Z',
    D: 'M0 0H23L30 7V37L23 44H0ZM11 9V35H17L19 33V11L17 9Z',
    F: 'M0 0H29V9H11V18H26V27H11V44H0Z',
    H: 'M0 0H11V17H19V0H30V44H19V26H11V44H0Z',
    L: 'M0 0H11V35H29V44H0Z',
    N: 'M0 0H11L20 22V0H30V44H19L10 22V44H0Z',
    O: 'M6 0H24L30 6V38L24 44H6L0 38V6ZM11 9V35H19V9Z',
    S: 'M6 0H30V9H11V16L24 19L30 25V38L24 44H0V35H19V28L6 25L0 19V6Z',
    T: 'M0 0H30V9H20V44H10V9H0Z',
    U: 'M0 0H11V35H19V0H30V38L24 44H6L0 38Z',
}

function line(word: string): string {
    let paths = ''
    let x = 0
    for (const letter of word) {
        if (letter === ' ') {
            x += 13
            continue
        }
        paths += `<path transform="translate(${x} 0)" d="${letters[letter]}"/>`
        x += 33
    }
    return paths
}

export const title = `<svg viewBox="0 0 300 84" role="img" aria-label="Last of a Thousand">
    <defs>
        <linearGradient id="fire" x2="0" y2="1">
            <stop stop-color="#fff390"/><stop offset="1" stop-color="#ff9f19"/>
        </linearGradient>
        <g id="text" transform="translate(28 5) skewX(-13)" fill-rule="evenodd">
            <g transform="translate(63 0) scale(.54 .49)" fill="#fff8e8">${line('LAST OF A')}</g>
            <path fill="#ff6542" d="M6 2H57V9H20ZM26 13H57V20H40ZM200 2H251L237 9H200ZM200 13H231L216 20H200Z"/>
            <g transform="translate(0 25)" fill="url(#fire)">${line('THOUSAND')}</g>
        </g>
    </defs>
    <g stroke="#221630" stroke-linejoin="round" stroke-width="8">
        <use href="#text" y="4" x="-1"/><use href="#text"/>
    </g>
    <use href="#text"/>
</svg>`

export const icons = {
    sound: 'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q25 12 19 19',
    muted: 'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M16 15L22 9',
    restart: 'M4 10A8 8 0 1 1 6 18M4 4V10H10',
    clock: 'M4 14A8 8 0 1 0 20 14A8 8 0 1 0 4 14M12 14L15 10M10 2H14M12 2V5M18 8L20 6',
    left: 'M16 4 8 12 16 20',
    right: 'M8 4 16 12 8 20',
    brake: 'M7 5V19M12 5V19M17 5V19',
    play: 'M6 3 21 12 6 21Z',
    pause: 'M8 5V19M16 5V19',
    slip: 'M1 5 8 12 1 19M8 5 15 12 8 19M15 5 22 12 15 19',
}

export function icon(key: keyof typeof icons): string {
    return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${key === 'play' ? 'currentColor' : 'none'}"
        stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.3">
        <path d="${icons[key]}"/></svg>`
}
