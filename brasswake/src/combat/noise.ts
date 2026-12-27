import { fightBeat } from '../sound/bout.ts'
import type { Exchange } from '../sound/bout.ts'
import { note } from '../sound/mix.ts'
import { Output } from '../sound/output.ts'
import type { Bout, Order } from './bout.ts'

export function noise(output = new Output()) {
    function play(game: Bout, result?: Exchange, plan: Order = 'wait', ate = false, dry = false, target = 28) {
        output.battle(fightBeat(game, result, plan, ate, dry, target))
    }
    return {
        wake: output.wake,
        toggle: output.toggle,
        play,
        seat: () => output.send([note('seat')]),
        yard: (t: number, fighting: boolean) => output.environment('yard', t, fighting),
    }
}
