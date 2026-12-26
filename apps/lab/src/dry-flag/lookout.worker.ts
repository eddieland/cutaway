import { runUp } from './forecast.ts'
import { Beach } from './tide.ts'

const copy = new Beach(0)
addEventListener('message', (event: MessageEvent<Beach>) => {
    const peak = runUp(Object.assign(copy, event.data))
    globalThis.postMessage(peak, { transfer: [peak.buffer] })
})
