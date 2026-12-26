import { black, c, disk, path, push } from './ink.ts'

export function works(h: number, y: number, t: number, travel: number) {
    c.fillStyle = '#ff674a'
    c.fillRect(0, 0, 1440, y)
    disk(1117, y * 0.43, y * 0.28, '#ffe466')
    for (let i = 0; i < 19; i++) {
        push(i * 93 - (travel % 93), y * 0.76, 0.72 + Math.sin(i * 6) * 0.23)
        c.translate(0, Math.exp(-6 * ((t + 1) % 2)) * 33)
        path('M-51 0V-101H-27V-174H-38V-202H13V-177H2V-101H15V-129H43V0Z', '#cf3553')
        c.restore()
    }
    c.fillStyle = '#ffbd4c'
    c.fillRect(0, y * 0.76, 1440, y * 0.25)
    c.fillStyle = black
    c.fillRect(0, y - 1, 1440, h - y + 2)
}
export function forgeFoe(x: number, y: number, size: number, _t: number, boss: boolean, danger: boolean, blow: number) {
    push(x, y, size * (boss ? 1.15 : 0.72))
    for (let i = -2; i <= 2; i++) {
        disk(i * 61, -31, 36, black)
    }
    path('M-175 -69L-144 -194Q-132 -242 -62 -243H75L166 -184L190 -63Z', black)
    push(125, -136, 1, 0.15 + (danger ? 0.38 : 0) - blow * 0.75)
    path('M0 -12L-245 -84L-245 -60L0 12Z', black)
    push(-255, -86, 1, -0.24)
    path('M-51 -52H56V55H-51Z', black)
    c.restore()
    c.restore()
    c.restore()
}
