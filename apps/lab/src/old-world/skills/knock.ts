import { note } from '../sound/mix.ts'
import { Output } from '../sound/output.ts'
import type { Cue } from '../sound/voices.ts'

export function workshop(output = new Output()) {
    function sound(id: Cue, volume = 1, delay = 0, speed = 1) {
        output.send([note(id, 'contact', delay, volume, speed)])
    }
    function knock(wood: boolean, n: number, last: boolean) {
        sound(wood ? (last ? 'split' : 'wood') : 'stone', 0.84, 0, 0.94 + (n % 4) * 0.045)
        if (last && !wood) {
            sound('split', 0.75, 0.068)
        }
    }
    return {
        unlock: output.wake,
        toggle: output.toggle,
        knock,
        sound,
        bank: (t: number) => output.environment('river', t),
    }
}
