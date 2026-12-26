/** Every selectable tick, including a second cut short by the line. Run with node tools/thirty-fools/src/bot.ts */
import { cast } from '../../../apps/lab/src/thirty-fools/cast.ts'
import { HZ, drive, stage } from '../../../apps/lab/src/thirty-fools/drive.ts'

console.log('| Fool | Solo (s) | Best gain (s) | Median gain (s) | Start (s) | Distance | Road |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: | --- |')
for (const [i, driver] of cast.entries()) {
    const s = stage(driver)
    const before = drive(s)
    const gains = before.frames
        .slice(0, -1)
        .map((f, t) => ({ gain: before.seconds - drive(s, t, before).seconds, t, m: f.m }))
    const sorted = gains.toSorted((a, b) => b.gain - a.gain)
    const best = sorted[0]
    const low = sorted[Math.floor((sorted.length - 1) / 2)]
    const high = sorted[Math.floor(sorted.length / 2)]
    if (!best || !low || !high) {
        throw new Error('No lap')
    }
    const bend = s.track.at(best.m).bend
    const section = bend === 0 ? 'straight' : bend > 0 ? 'right' : 'left'
    const median = (low.gain + high.gain) / 2
    const percent = Math.round((best.m / s.track.lengthM) * 100)
    console.log(
        `| ${i + 1}. ${driver.name} | ${before.seconds.toFixed(2)} | ${best.gain.toFixed(2)} | ` +
            `${median.toFixed(2)} | ${(best.t / HZ).toFixed(2)} | ${percent}% | ${driver.plan + 1} · ${section} |`,
    )
}
