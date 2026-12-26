/** A habit changes a control. A fright makes the driver stamp on the brakes when something changes. */
export interface Habit {
    late?: number
    early?: number
    slowHands?: number
    fixation?: number
    stubborn?: number
    exit?: number
    cut?: number
    panic?: 'crest' | 'tires' | 'leader' | 'speed' | 'reverse' | 'brake' | 'wall' | 'coast' | 'shade'
    threshold?: number
    side?: number
}

function driver(
    name: string,
    quote: string,
    plan: number,
    offset: number,
    habit: Habit,
    landmark = 0,
    reverse = false,
) {
    return { name, quote, plan, offset, habit, landmark, reverse }
}
export type Driver = ReturnType<typeof driver>

export const cast = [
    driver('Benny Brakelast', '“Plenty of room.”', 0, 0.47, { late: 6 }),
    driver('Eager Bea', '“I like to get a head start.”', 1, 0.27, { early: 14 }),
    driver('Cliff Hanger', '“Is there road on the other side?”', 2, 0.03, { panic: 'crest' }, 0.72),
    driver('Wally Eyeful', '“Look at that lovely wall!”', 4, 0.06, { fixation: 1 }, 0.25),
    driver('Dot Decibel', '“Was that a squeak?”', 3, 0.03, { panic: 'tires', threshold: 17.3 }),
    driver('Pete Repeat', '“He must know a shortcut.”', 5, 0.28, { panic: 'leader' }),
    driver('Vera Vroom', '“Three digits? Absolutely not.”', 2, 0.4, { panic: 'speed', threshold: 30 }),
    driver('Hugo Wide', '“Give the curb some space.”', 1, 0.32, { cut: -6 }),
    driver('Lola Linger', '“Unwind the wheel? Now?”', 0, 0.93, { slowHands: 11 }),
    driver('Skip Shift', '“I miss the quiet bits.”', 4, 0.55, { panic: 'coast' }),
    driver('Portia Port', '“My good side is my left.”', 3, 0.19, { early: 11, side: -1 }),
    driver('Barry Barrier', '“It’s coming right at us!”', 5, 0.42, { panic: 'wall' }, 0.57),
    driver('Mo Mower', '“Grass is road with a haircut.”', 2, 0.24, { cut: 7, side: 1 }),
    driver('Tess Topgear', '“No lifting on the way out.”', 0, 0.19, { exit: 12 }),
    driver('Sunny Squint', '“Who turned off the sun?”', 1, 0.8, { panic: 'shade' }, 0.82, true),
    driver('Nina Noodle', '“Left? But we just went right!”', 3, 0.05, { panic: 'reverse' }),
    driver('Otis Oops', '“The pedal kicked back!”', 5, 0.5, { panic: 'brake', threshold: 29 }, 0, true),
    driver('Gus Grudge', '“I finish what I start.”', 4, 0.72, { stubborn: 1, late: 5 }),
    driver('Rita Right', '“Clockwise is such a chore.”', 1, 0.18, { late: 10, side: 1 }, 0, true),
    driver('Timid Tilly', '“No peeking over the hill.”', 0, 0.66, { panic: 'crest', early: 10 }, 0.42, true),
    driver('Bill Blindspot', '“I turn when the wall tells me.”', 2, 0.72, { fixation: 0.8, late: 7 }, 0.64),
    driver('Nell Nervy', '“That squeal follows me!”', 4, 0.21, { panic: 'tires', late: 5, threshold: 18.5 }),
    driver('Max Mirror', '“Just follow those brake lights.”', 1, 0.64, { panic: 'leader', early: 11 }),
    driver('Fran Fanbelt', '“A straight is a dare.”', 3, 0.51, { panic: 'speed', exit: 8, threshold: 31 }),
    driver('Bert Bothfeet', '“Brake hard. Turn harder.”', 2, 0.8, { panic: 'brake', early: 15, threshold: 27 }),
    driver('Ivy Inside', '“Can we clip both corners?”', 0, 0.07, { cut: 4, slowHands: 11 }),
    driver('Sal Slalom', '“One good turn deserves another.”', 2, 0.94, { panic: 'reverse', slowHands: 8 }, 0, true),
    driver('Kit Kerb', '“It’s the shadows that get me.”', 1, 0.35, { panic: 'shade', cut: -2 }, 0.62),
    driver('Dash Doubledown', '“Too fast? Turn sooner.”', 3, 0.58, { late: 5, early: 13 }, 0, true),
    driver('Major Mayhem', '“When in doubt, keep turning.”', 0, 0.35, { late: 6, stubborn: 1, slowHands: 13 }),
]
