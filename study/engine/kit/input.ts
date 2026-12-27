// Gates drag capture, Cutaway cancellation and Airstrafe one-shot keys.
export function direction(canvas: HTMLCanvasElement, signal: AbortSignal, active: () => boolean) {
    const keys = new Set<string>()
    let pointer = -1
    let touch = 0
    const options = { signal }
    function move(e: PointerEvent) {
        if (e.pointerId === pointer) {
            touch = e.clientX < innerWidth / 2 ? -1 : 1
        }
    }
    function release(e: PointerEvent) {
        if (e.pointerId === pointer) {
            pointer = -1
            touch = 0
        }
    }
    canvas.addEventListener(
        'pointerdown',
        (e) => {
            if (!active() || !e.isPrimary) {
                return
            }
            canvas.setPointerCapture(e.pointerId)
            pointer = e.pointerId
            move(e)
        },
        options,
    )
    canvas.addEventListener('pointermove', move, options)
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        canvas.addEventListener(event, release, options)
    }
    addEventListener(
        'keydown',
        (e) => {
            if (active() && !e.repeat) {
                keys.add(e.code)
            }
        },
        options,
    )
    addEventListener(
        'keyup',
        (e) => {
            keys.delete(e.code)
        },
        options,
    )
    return {
        read() {
            const right = keys.has('KeyD') || keys.has('ArrowRight')
            const left = keys.has('KeyA') || keys.has('ArrowLeft')
            return touch || Number(right) - Number(left)
        },
        clear() {
            keys.clear()
            touch = 0
            pointer = -1
        },
    }
}
