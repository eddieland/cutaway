/** Dev only. Forwards errors, warnings and reports from the page to the Vite dev server. */
export function report(kind: string, data: unknown): void {
    // Date.now() is fine here: this is a log timestamp, not simulation or scheduling logic.
    const body = JSON.stringify({ kind, t: Date.now(), ua: navigator.userAgent, data })
    navigator.sendBeacon('/__lab/report', body)
}

export function installDeviceBridge(): void {
    addEventListener('error', (event) => report('error', event.message))
    addEventListener('unhandledrejection', (event) => report('rejection', String(event.reason)))
    const warn = console.warn.bind(console)
    const error = console.error.bind(console)
    console.warn = (...args: unknown[]) => {
        report('warn', args.map(String))
        warn(...args)
    }
    console.error = (...args: unknown[]) => {
        report('error', args.map(String))
        error(...args)
    }
}
