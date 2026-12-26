// A silent source ending on the render clock wakes the producer. The wakeup may be late;
// only absolute AudioNode start times make sound. Suspension freezes both notes and wakeups.
export function queue(
    ctx: AudioContext,
    deadline: (note: number) => number,
    write: (note: number, atSec: number) => boolean,
    initial: number,
    lead: (note: number) => number = () => 0.215,
): () => void {
    let next = initial
    let alarm: AudioBufferSourceNode | undefined
    const silence = ctx.createBuffer(1, 1, ctx.sampleRate)
    function fill(): void {
        while (deadline(next) - lead(next) <= ctx.currentTime + 0.008) {
            if (!write(next, deadline(next))) {
                return
            }
            next++
        }
        alarm = ctx.createBufferSource()
        alarm.buffer = silence
        alarm.connect(ctx.destination)
        alarm.addEventListener('ended', fill, { once: true })
        alarm.start(deadline(next) - lead(next))
    }
    fill()
    return () => {
        if (alarm !== undefined) {
            alarm.removeEventListener('ended', fill)
            alarm.disconnect()
        }
    }
}
