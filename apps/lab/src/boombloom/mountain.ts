import { black, c, disk, path, push } from './ink.ts'

export function mountain(h: number, y: number, _t: number, travel: number) {
    c.fillStyle = '#9283ff'
    c.fillRect(0, 0, 1440, y)
    disk(1117, y * 0.43, y * 0.28, '#f3d6ff')
    for (let i = 0; i < 6; i++) {
        push(i * 360 - (travel % 360), y * 0.77, y / 710)
        path('M-389 20L-65 -231L-40 -212L-12 -251L39 -201L107 -115L356 21Z', '#6881ec')
        path('M-12 -251L9 -151L-48 -96L5 -108L-63 5L198 0L107 -115L39 -201Z', '#564aca')
        c.restore()
    }
    c.fillStyle = '#c8fffd'
    c.fillRect(0, y * 0.77, 1440, y * 0.24)
    c.fillStyle = black
    c.fillRect(0, y - 1, 1440, h - y + 2)
}
export function iceFoe(x: number, y: number, size: number, t: number, boss: boolean, danger: boolean, blow: number) {
    push(x, y, size * (boss ? 1.23 : 0.82))
    for (let i = -1; i <= 1; i += 2) {
        disk(107 * i, -38 + 13 * i * Math.sin(t * Math.PI), 46, black)
    }
    path('M-142 -202Q-75 -292 50 -240C152 -240 192 -140 182 -59L149 -69L152 -26L107 -42Q13 3 -122 -54Z', black)
    push(-95, -115, 1, (danger ? 0.92 : 0) - blow)
    path('M38 0C61 143 -98 146 -122 51L-75 38Q-27 92 -35 -2Q-27 -41 38 0Z', black)
    c.restore()
    path('M-143 -161Q-235 -141 -235 -218Q-255 -83 -142 -99Z', black)
    c.restore()
}
