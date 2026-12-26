import { circle, cream, cuts, ink, path, place } from './press.ts'

export function picture(s: string, box = '0 0 100 100') {
    return `<svg preserveAspectRatio="xMinYMid slice" viewBox="${box}" aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg">${s}</svg>`
}
const sun = circle(270, 119, 87, '#ffcf70') + circle(270, 119, 69, '#ffe9a0')
const hills =
    path('M0 133L89 68L114 89L194 31L270 145L365 61L407 114L519 6L726 95L958 34V253H0Z', '#db7044') +
    path('M0 96L96 143L174 96L318 188L492 53L662 172L988 0V260H0Z', '#a75342')
const gull = path('M0 0Q15 1 20 12Q23 0 43 -4Q23 4 20 18Q15 5 0 0')
const flight = place(gull, 286, 61, 0.5) + place(gull, 316, 52, 0.4) + place(gull, 338, 78, 0.33)
const tower =
    path('M2 33H53V118H2ZM-5 33L24 1L58 33Z', '#23505a') +
    path('M9 46H17V59H9ZM23 46H31V59H23ZM35 69H45V85H35Z', '#eeb867')
const water =
    path('M0 190H960V360H0Z', '#508d82') +
    path('M0 232L104 216L340 230L405 215L665 220L960 208V360H0Z', '#2c6769') +
    path('M170 191H343L237 202ZM265 209H407L183 216ZM304 241H367L251 249ZM22 260H136L77 267Z', '#eba951')
const skyline =
    place(tower, 7, 64, 1.2) +
    place(tower, 51, 99, 0.8) +
    place(tower, 119, 115, 0.7) +
    place(tower, 371, 101, 0.79) +
    place(tower, 405, 62, 1.14) +
    place(tower, 921, 13, 1.6)
const road =
    path('M0 175L161 195L360 172L820 164L960 180V202L350 195L162 214L0 198Z') +
    path('M11 187H28V243H11ZM108 197H125V226H108ZM368 182H385V247H368ZM870 175H911V238H870Z')
const pier =
    path('M0 284L268 269L972 287V360H0Z', '#a95032') +
    path('M0 289L355 278L185 289ZM238 308L760 297L579 309ZM0 338L362 314L309 327Z', '#e78c50') +
    path('M0 340L920 313L960 319V360H0Z', ink)
const shade =
    path('M0 0H171L125 14L107 48L85 21L63 70L41 39L0 87ZM0 0H28V303H0Z') +
    path('M70 0Q273 88 459 0H450Q280 77 73 0Z') +
    path('M120 18L145 25L124 60ZM167 29L191 33L171 60ZM363 29L392 24L389 55Z', '#c43828')
export const panorama = picture(
    `${sun + hills + flight + skyline + water + road}<g class="boat">${place(cuts.punt, 306, 141, 0.99)}</g>${pier}${
        shade
    }${place(cuts.bell, 42, 66, 0.56)}${place(cuts.wood, -10, 216, 1.24)}`,
    '0 0 960 360',
)

export function lamps(west: number, east: number, n: number) {
    const posts = Array.from({ length: n * 2 }, (_, i) => {
        const on = i < west || i >= n * 2 - east
        const x = 8 + (i * 944) / (n * 2 - 1)
        return place(
            path('M-3 0H3V30H-3Z') +
                circle(0, 0, 8, ink) +
                (on
                    ? circle(0, 0, 14, '#ffbc394d') + circle(0, 0, 6) + circle(-1, -1, 3, cream)
                    : circle(0, 0, 3, '#38676b')),
            x,
            12,
        )
    })
    return picture(path('M0 27H960V42H0Z') + posts.join(''), '0 0 960 42')
}
