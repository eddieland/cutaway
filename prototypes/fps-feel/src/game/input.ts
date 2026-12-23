// Input: mouse, keyboard and gamepad in, one InputCmd per simulation tick out (docs/FEEL.md, section 5).
//
// Two clocks meet here. View angles are written into game.viewYaw and game.viewPitch the moment a mouse event
// arrives (and once a frame for the stick), so the camera always draws the newest look. Buttons are held state plus
// press and release latches that the next tick consumes, so a tap shorter than a tick is still one press. sample()
// reads both into the command: the look you see is the look that fires.
//
// Mouse counts are a displacement and are never scaled by time; stick deflection is a rate and always is.

import { wrapAngle } from '../sim/math.ts'
import { BTN_CROUCH, BTN_FIRE, BTN_GRAPPLE, BTN_JUMP, WEAPON_COUNT } from '../sim/types.ts'
import type { InputCmd } from '../sim/types.ts'
import type { Frame, Game, System } from './api.ts'

export type InputSystem = System & {
    frame(f: Frame): void
    /** Fills the command for the next tick and consumes the latched presses, releases and weapon choice. */
    sample(cmd: InputCmd): void
    /** Mouse counts through the same path as a real mouse, below the pointer lock check (latency and capture tools). */
    injectMouse(dx: number, dy: number): void
    /** Holds or releases BTN_* bits as one more input source, through the same latches as a key (tools). */
    injectButton(buttons: number, down: boolean): void
    /** Ask for the pointer. onGrant runs when play may start: locked, or allowed to run without a lock. */
    acquire(fromPad?: boolean): void
    /** Give the pointer back to the page. */
    release(): void
    /** Drop every held key and button (pause, blur): nothing stays stuck down. */
    clear(): void
    isLocked(): boolean
    onGrant: () => void
    onLost: () => void
}

const DEG = Math.PI / 180
const PITCH_LIMIT = 89 * DEG
// Sensitivity is hundredths of a degree per count: 2.2 is Quake's m_yaw 0.022 at sensitivity 1.
const RAD_PER_COUNT = DEG / 100

// Without raw input, some browsers have produced a lone huge delta when the hidden cursor recenters. One event is
// dropped only when it is both large and far out of family with the one before it, so a real flick (which ramps over
// several events) always passes.
// A flick's first frame from rest can pass 500 counts at 60 Hz, and with nothing before it the ratio test cannot
// save it; the lock warp this guards against is far larger.
const SPIKE_COUNTS = 2000
const SPIKE_RATIO = 8
const SPIKE_MEMORY_MS = 100

// Chrome refuses a new lock for about a second after Esc. A refusal inside this window means "click again", not
// "this page cannot lock the pointer".
const RELOCK_COOLDOWN_MS = 1500
// One weapon step per wheel notch: a free-spinning wheel or a trackpad sends bursts.
const WHEEL_GAP_MS = 40

// Button slots: bit (1 << slot) is the matching BTN_* constant.
const SLOT_JUMP = 0
const SLOT_CROUCH = 1
const SLOT_FIRE = 2
const SLOT_GRAPPLE = 3
const SLOT_COUNT = 4
const SLOT_BITS = [BTN_JUMP, BTN_CROUCH, BTN_FIRE, BTN_GRAPPLE]

// Each slot remembers which physical sources hold it, so letting go of Shift does not release a slide that C or the
// gamepad still holds.
const SRC_A = 1
const SRC_B = 2
const SRC_C = 4
const SRC_PAD = 8
const SRC_INJECT = 16

// Gamepad, standard mapping.
const PAD_A = 1 << 0
const PAD_B = 1 << 1
const PAD_Y = 1 << 3
const PAD_LB = 1 << 4
const PAD_RB = 1 << 5
const PAD_BACK = 1 << 8
const PAD_START = 1 << 9
const PAD_R3 = 1 << 11
const PAD_UP = 1 << 12
const PAD_DOWN = 1 << 13
const PAD_LEFT = 1 << 14
const PAD_RIGHT = 1 << 15
const PAD_LT_INDEX = 6
const PAD_RT_INDEX = 7
const PAD_BUTTONS = 17

const PAD_OUTER = 0.95
const PAD_MOVE_EXTRA_INNER = 0.03 // the left stick rests less precisely than the right
const PAD_MOVE_FULL = 0.85 // full run speed before the rim, so a worn stick still sprints
const PAD_LOOK_EXPONENT = 1.8
const PAD_PITCH_RATIO = 0.625
const PAD_TRIGGER_PRESS = 0.12
const PAD_TRIGGER_RELEASE = 0.08
// Turn boost: a stick pinned to the rim wants a fast turn, not fine aim.
const PAD_BOOST_RIM = 0.92
const PAD_BOOST_DELAY_S = 0.15
const PAD_BOOST_RAMP_S = 0.33
const PAD_BOOST_GAIN = 0.75

function isTyping(e: Event): boolean {
    const t = e.target
    if (!(t instanceof HTMLElement)) return false
    return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
}

export function createInput(game: Game): InputSystem {
    const canvas = game.canvas

    // ---- buttons -----------------------------------------------------------------------------------------------

    const sources = new Uint8Array(SLOT_COUNT)
    let pressLatch = 0
    let releaseLatch = 0
    let lastButtons = 0

    function setSource(slot: number, source: number, down: boolean): void {
        const before = sources[slot]
        const after = down ? before | source : before & ~source
        if (after === before) return
        sources[slot] = after
        if (before === 0) pressLatch |= SLOT_BITS[slot]
        else if (after === 0) releaseLatch |= SLOT_BITS[slot]
    }

    // ---- movement keys -------------------------------------------------------------------------------------------

    let keyForward = false
    let keyBack = false
    let keyLeft = false
    let keyRight = false
    // Opposite keys held together: the newer one wins instead of canceling to a stop, so a strafe reverses on the
    // press and never waits for the other finger to lift.
    let strafeNewest = 0
    let walkNewest = 0
    let padMoveX = 0
    let padMoveZ = 0

    // ---- weapons -------------------------------------------------------------------------------------------------

    let selectLatch = -1
    let currentWeapon = 0
    let previousWeapon = -1
    let lastWheelMs = -1e9

    /** The weapon in hand, or the one already on its way up. */
    function weaponInHand(): number {
        const actor = game.world.actors[game.localActor]
        if (actor === undefined) return 0
        return actor.pendingWeapon >= 0 ? actor.pendingWeapon : actor.weapon
    }

    function cycleWeapon(dir: number): void {
        const actor = game.world.actors[game.localActor]
        const from = selectLatch >= 0 ? selectLatch : weaponInHand()
        // Skip the empty ones; if everything is empty, step anyway so the wheel never feels dead.
        for (let i = 1; i < WEAPON_COUNT; i++) {
            const w = (from + dir * i + WEAPON_COUNT * i) % WEAPON_COUNT
            if (actor === undefined || actor.ammo[w] > 0) {
                selectLatch = w
                return
            }
        }
        selectLatch = (from + dir + WEAPON_COUNT) % WEAPON_COUNT
    }

    function selectPrevious(): void {
        if (previousWeapon >= 0) selectLatch = previousWeapon
        else cycleWeapon(1)
    }

    // ---- look ----------------------------------------------------------------------------------------------------

    /** Turns the view by a displacement, in radians: right and down are positive, like mouse counts. */
    function turn(right: number, down: number): void {
        let yaw = game.viewYaw - right
        if (yaw > Math.PI || yaw <= -Math.PI) yaw = wrapAngle(yaw)
        let pitch = game.viewPitch - (game.settings.invertY ? -down : down)
        if (pitch > PITCH_LIMIT) pitch = PITCH_LIMIT
        else if (pitch < -PITCH_LIMIT) pitch = -PITCH_LIMIT
        game.viewYaw = yaw
        game.viewPitch = pitch
    }

    function mouseCounts(dx: number, dy: number): void {
        const k = game.settings.sensitivity * RAD_PER_COUNT
        turn(dx * k, dy * k)
    }

    // ---- pointer lock --------------------------------------------------------------------------------------------

    let locked = false
    let lockPending = false
    let lockByPromise = false
    let wantRaw = false
    // Running without a lock because this page cannot have one (a sandboxed frame, an old browser): plain mouse
    // movement turns the view. Worse than a lock, far better than a game that will not start.
    let loose = false
    let lastExitMs = -1e9
    let retryQueued = false

    function retryLock(): void {
        retryQueued = false
        if (locked || lockPending || !game.paused) return
        // Asked with the gesture gone, the refusal would read as "this page cannot lock" and start play loose.
        const activation = navigator.userActivation
        if (activation !== undefined && !activation.isActive) return
        requestLock()
    }

    function lockFailed(): void {
        if (!lockPending) return
        lockPending = false
        const waitMs = RELOCK_COOLDOWN_MS - (performance.now() - lastExitMs)
        if (waitMs > 0) {
            // The menu still says "click to resume" and the player just did: ask once more when the browser's
            // cooldown ends instead of eating the click.
            if (retryQueued) return
            retryQueued = true
            setTimeout(retryLock, waitMs + 20)
            return
        }
        loose = true
        api.onGrant()
    }

    function onRawRefused(err: unknown): void {
        // NotSupportedError is the platform saying "no raw input here": ask again for an ordinary lock.
        if (!(err instanceof DOMException) || err.name !== 'NotSupportedError') {
            lockFailed()
            return
        }
        wantRaw = false
        let plain: unknown
        try {
            plain = canvas.requestPointerLock()
        } catch {
            lockFailed()
            return
        }
        if (plain instanceof Promise) plain.catch(lockFailed)
    }

    function requestLock(): void {
        lockPending = true
        wantRaw = true
        let asked: unknown
        try {
            asked = canvas.requestPointerLock({ unadjustedMovement: true })
        } catch {
            lockFailed()
            return
        }
        if (asked instanceof Promise) {
            lockByPromise = true
            asked.catch(onRawRefused)
        } else {
            // An older browser: no promise, the option was ignored, and the answer comes as an event.
            lockByPromise = false
            wantRaw = false
        }
    }

    function acquire(fromPad = false): void {
        if (locked || fromPad) {
            api.onGrant()
            return
        }
        if (typeof canvas.requestPointerLock !== 'function') {
            loose = true
            api.onGrant()
            return
        }
        // Already known to run without a lock: play now, and keep asking, because a lock is an upgrade.
        if (loose) api.onGrant()
        if (lockPending) return
        // No user gesture, no lock: asking anyway only produces a refusal that says nothing about this page.
        const activation = navigator.userActivation
        if (activation !== undefined && !activation.isActive) return
        requestLock()
    }

    function release(): void {
        if (document.pointerLockElement === canvas) document.exitPointerLock()
    }

    function onLockChange(): void {
        const now = document.pointerLockElement === canvas
        if (now === locked) return
        locked = now
        lockPending = false
        if (now) {
            loose = false
            game.rawMouse = wantRaw
            api.onGrant()
        } else {
            game.rawMouse = false
            lastExitMs = performance.now()
            clear()
            api.onLost()
        }
    }

    function onLockError(): void {
        // With a promise the rejection is the answer (and may be followed by a retry); this event would be a second.
        if (!lockByPromise) lockFailed()
    }

    // ---- mouse ---------------------------------------------------------------------------------------------------

    let lastMoveMs = -1e9
    let lastMoveCounts = 0
    let spikeDropped = false

    /** Whether a mouse event drives the game right now. */
    function mouseLive(e: MouseEvent): boolean {
        if (game.paused) return false
        if (locked) return true
        // Tools dispatch synthetic events where no lock can be had; a person's unlocked mouse only counts when loose.
        return e.isTrusted ? loose : game.auto
    }

    function onMouseMove(e: MouseEvent): void {
        if (!mouseLive(e)) return
        const dx = e.movementX
        const dy = e.movementY
        if (!game.rawMouse) {
            const counts = Math.max(Math.abs(dx), Math.abs(dy))
            const before = e.timeStamp - lastMoveMs < SPIKE_MEMORY_MS ? lastMoveCounts : 0
            lastMoveMs = e.timeStamp
            lastMoveCounts = counts
            if (counts > SPIKE_COUNTS && counts > before * SPIKE_RATIO && !spikeDropped) {
                spikeDropped = true
                return
            }
            spikeDropped = false
        }
        mouseCounts(dx, dy)
    }

    function onMouseDown(e: MouseEvent): void {
        if (game.paused) {
            // The menu's own buttons sit above the canvas and take their clicks; a click that reaches the canvas is
            // "let me in".
            if (e.isTrusted && e.target === canvas && e.button === 0) game.play()
            return
        }
        // Playing with no lock (tools' auto mode, a gamepad start, a page that refused): a click is the gesture a
        // lock needs, so take the chance.
        if (!locked && e.isTrusted && e.target === canvas) acquire()
        if (!mouseLive(e)) return
        if (e.button === 0) setSource(SLOT_FIRE, SRC_A, true)
        else if (e.button === 2) setSource(SLOT_GRAPPLE, SRC_A, true)
        e.preventDefault()
    }

    function onMouseUp(e: MouseEvent): void {
        // Releases always count, whatever the state: a button must never stay down.
        if (e.button === 0) setSource(SLOT_FIRE, SRC_A, false)
        else if (e.button === 2) setSource(SLOT_GRAPPLE, SRC_A, false)
    }

    function onWheel(e: WheelEvent): void {
        if (game.paused || isTyping(e)) return
        if (!locked && !loose && !game.auto) return
        e.preventDefault()
        if (e.deltaY === 0 || e.timeStamp - lastWheelMs < WHEEL_GAP_MS) return
        lastWheelMs = e.timeStamp
        cycleWeapon(e.deltaY > 0 ? 1 : -1)
    }

    function onContextMenu(e: Event): void {
        e.preventDefault() // the right button is the grapple
    }

    // ---- keyboard ------------------------------------------------------------------------------------------------

    /**
     * Applies one key by its physical position. `edge` is false for an auto-repeat, which must not choose a weapon
     * or restart again. Returns false for a key the game does not use.
     */
    function key(code: string, down: boolean, edge: boolean): boolean {
        switch (code) {
            case 'KeyW':
            case 'ArrowUp':
                keyForward = down
                if (down && edge) walkNewest = 1
                return true
            case 'KeyS':
            case 'ArrowDown':
                keyBack = down
                if (down && edge) walkNewest = -1
                return true
            case 'KeyA':
            case 'ArrowLeft':
                keyLeft = down
                if (down && edge) strafeNewest = -1
                return true
            case 'KeyD':
            case 'ArrowRight':
                keyRight = down
                if (down && edge) strafeNewest = 1
                return true
            case 'Space':
                setSource(SLOT_JUMP, SRC_A, down)
                return true
            // Never Control: Ctrl+W closes the tab, and W is held for most of a run.
            case 'ShiftLeft':
                setSource(SLOT_CROUCH, SRC_A, down)
                return true
            case 'ShiftRight':
                setSource(SLOT_CROUCH, SRC_B, down)
                return true
            case 'KeyC':
                setSource(SLOT_CROUCH, SRC_C, down)
                return true
            case 'KeyE':
                setSource(SLOT_GRAPPLE, SRC_B, down)
                return true
            case 'Digit1':
                if (down && edge) selectLatch = 0
                return true
            case 'Digit2':
                if (down && edge) selectLatch = 1
                return true
            case 'Digit3':
                if (down && edge) selectLatch = 2
                return true
            case 'Digit4':
                if (down && edge) selectLatch = 3
                return true
            case 'KeyQ':
                if (down && edge) selectPrevious()
                return true
            case 'KeyR':
                if (down && edge) game.restart()
                return true
            case 'Tab':
                return true // swallowed: focus must not walk off the game mid-run
            default:
                return false
        }
    }

    function isMoveKey(code: string): boolean {
        return code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (isTyping(e)) return
        if (e.code === 'Escape') {
            // While locked the browser takes Esc for itself and the lock change does the pausing. This is the path
            // for play without a lock. Resuming needs a click for the lock, except in auto mode, which needs none.
            if (e.repeat) return
            if (!game.paused) game.pause()
            else if (game.auto) game.play()
            return
        }
        if (game.paused || e.metaKey) return
        // Control held is a browser shortcut (Ctrl+R, Ctrl+1) and stays one. The move keys are the exception: a
        // crouch-key habit must not open "save page" or "bookmark" in the middle of a strafe.
        if (e.ctrlKey && !isMoveKey(e.code)) return
        if (key(e.code, true, !e.repeat)) e.preventDefault()
    }

    function onKeyUp(e: KeyboardEvent): void {
        // Releases always count, paused or not: a key must never stay down.
        key(e.code, false, true)
    }

    // ---- gamepad -------------------------------------------------------------------------------------------------

    let padCount = 0
    let padBroken = false
    let padPrev = 0
    let padFire = false
    let padGrapple = false
    let padBoostHeldS = 0
    let padBoost = 0

    function padRelease(): void {
        for (let i = 0; i < SLOT_COUNT; i++) setSource(i, SRC_PAD, false)
        padMoveX = 0
        padMoveZ = 0
        padFire = false
        padGrapple = false
        padBoostHeldS = 0
        padBoost = 0
    }

    function trigger(buttons: readonly GamepadButton[], index: number, wasDown: boolean): boolean {
        if (index >= buttons.length) return false
        const b = buttons[index]
        // Some drivers report a digital trigger: pressed with a value of zero.
        const value = b.pressed && b.value === 0 ? 1 : b.value
        return value > (wasDown ? PAD_TRIGGER_RELEASE : PAD_TRIGGER_PRESS)
    }

    /** Scaled radial deadzone: the magnitude is remapped from [inner, outer] to [0, 1] and the direction is kept. */
    function stickAmount(magnitude: number, inner: number): number {
        if (magnitude <= inner) return 0
        const m = (magnitude - inner) / (PAD_OUTER - inner)
        return m > 1 ? 1 : m
    }

    function pollPad(dt: number): void {
        // getGamepads allocates a snapshot on every call, so it is never called until a pad has announced itself.
        if (padCount === 0 || padBroken) return
        let pads: (Gamepad | null)[]
        try {
            pads = navigator.getGamepads()
        } catch {
            padBroken = true // a frame without the gamepad permission: stop asking
            padRelease()
            return
        }
        let pad: Gamepad | null = null
        for (let i = 0; i < pads.length; i++) {
            const p = pads[i]
            if (p === null || !p.connected) continue
            if (pad === null || (p.mapping === 'standard' && pad.mapping !== 'standard')) pad = p
        }
        if (pad === null) {
            padRelease()
            padPrev = 0
            return
        }

        const buttons = pad.buttons
        let bits = 0
        const count = buttons.length < PAD_BUTTONS ? buttons.length : PAD_BUTTONS
        for (let i = 0; i < count; i++) if (buttons[i].pressed) bits |= 1 << i
        const pressed = bits & ~padPrev
        padPrev = bits

        if ((pressed & PAD_START) !== 0) {
            // A pad needs no pointer, so Start resumes without asking for one.
            if (game.paused) acquire(true)
            else game.pause()
        }
        if (game.paused) return

        padFire = trigger(buttons, PAD_RT_INDEX, padFire)
        padGrapple = trigger(buttons, PAD_LT_INDEX, padGrapple)
        setSource(SLOT_JUMP, SRC_PAD, (bits & PAD_A) !== 0)
        setSource(SLOT_CROUCH, SRC_PAD, (bits & (PAD_B | PAD_R3)) !== 0)
        setSource(SLOT_FIRE, SRC_PAD, padFire)
        setSource(SLOT_GRAPPLE, SRC_PAD, padGrapple)

        if ((pressed & PAD_RB) !== 0) cycleWeapon(1)
        if ((pressed & PAD_LB) !== 0) cycleWeapon(-1)
        if ((pressed & PAD_Y) !== 0) selectPrevious()
        if ((pressed & PAD_UP) !== 0) selectLatch = 0
        if ((pressed & PAD_RIGHT) !== 0) selectLatch = 1
        if ((pressed & PAD_DOWN) !== 0) selectLatch = 2
        if ((pressed & PAD_LEFT) !== 0) selectLatch = 3
        if ((pressed & PAD_BACK) !== 0) game.restart()

        const axes = pad.axes
        const deadzone = game.settings.padDeadzone

        // Left stick: linear, and full speed a little before the rim.
        const lx = axes.length > 0 ? axes[0] : 0
        const ly = axes.length > 1 ? axes[1] : 0
        const lm = Math.sqrt(lx * lx + ly * ly)
        const move = stickAmount(lm, deadzone + PAD_MOVE_EXTRA_INNER) / PAD_MOVE_FULL
        if (move > 0) {
            const s = (move > 1 ? 1 : move) / lm
            padMoveX = lx * s
            padMoveZ = -ly * s // stick up is -1 and means forward
        } else {
            padMoveX = 0
            padMoveZ = 0
        }

        // Right stick: a rate, so it is integrated with the real frame time, here, at render rate.
        const rx = axes.length > 2 ? axes[2] : 0
        const ry = axes.length > 3 ? axes[3] : 0
        const rm = Math.sqrt(rx * rx + ry * ry)
        const look = stickAmount(rm, deadzone)
        if (rm > PAD_BOOST_RIM) {
            padBoostHeldS += dt
            if (padBoostHeldS > PAD_BOOST_DELAY_S) padBoost = Math.min(1, padBoost + dt / PAD_BOOST_RAMP_S)
        } else {
            padBoostHeldS = 0
            padBoost = 0
        }
        if (look > 0) {
            const s = Math.pow(look, PAD_LOOK_EXPONENT) / rm
            const yawRate = game.settings.padSensitivity * DEG
            turn(rx * s * yawRate * (1 + PAD_BOOST_GAIN * padBoost) * dt, ry * s * yawRate * PAD_PITCH_RATIO * dt)
        }
    }

    function onPadConnected(): void {
        padCount++
    }

    function onPadDisconnected(): void {
        if (padCount > 0) padCount--
        if (padCount === 0) {
            padRelease()
            padPrev = 0
        }
    }

    // ---- the system ----------------------------------------------------------------------------------------------

    function clear(): void {
        sources.fill(0)
        pressLatch = 0
        releaseLatch = 0
        keyForward = false
        keyBack = false
        keyLeft = false
        keyRight = false
        padMoveX = 0
        padMoveZ = 0
        padFire = false
        padGrapple = false
        padBoostHeldS = 0
        padBoost = 0
        selectLatch = -1
    }

    function sample(cmd: InputCmd): void {
        let x = keyLeft && keyRight ? strafeNewest : keyRight ? 1 : keyLeft ? -1 : 0
        let z = keyForward && keyBack ? walkNewest : keyForward ? 1 : keyBack ? -1 : 0
        x += padMoveX
        z += padMoveZ
        cmd.moveX = x > 1 ? 1 : x < -1 ? -1 : x
        cmd.moveZ = z > 1 ? 1 : z < -1 ? -1 : z

        // Float32 angles: a live run, a recorded ghost and a bot all hand the simulation bit-identical values.
        cmd.yaw = Math.fround(game.viewYaw)
        cmd.pitch = Math.fround(game.viewPitch)

        let held = 0
        for (let i = 0; i < SLOT_COUNT; i++) if (sources[i] !== 0) held |= SLOT_BITS[i]
        let buttons = held | pressLatch
        // Released and pressed again inside one tick: show the release now and carry the press to the next tick, so
        // the simulation sees two presses and not one long hold.
        const bounce = releaseLatch & buttons & lastButtons
        buttons &= ~bounce
        pressLatch = bounce
        releaseLatch = 0
        lastButtons = buttons
        cmd.buttons = buttons

        cmd.select = selectLatch
        selectLatch = -1
    }

    function injectButton(buttons: number, down: boolean): void {
        for (let i = 0; i < SLOT_COUNT; i++) if ((buttons & SLOT_BITS[i]) !== 0) setSource(i, SRC_INJECT, down)
    }

    function onTick(): void {
        const w = weaponInHand()
        if (w !== currentWeapon) {
            previousWeapon = currentWeapon
            currentWeapon = w
        }
    }

    function onWorld(): void {
        // Held keys survive a restart (W is still down); choices that belonged to the old world do not.
        currentWeapon = weaponInHand()
        previousWeapon = -1
        selectLatch = -1
        lastButtons = 0
    }

    const api: InputSystem = {
        frame: (f) => pollPad(f.dt),
        onTick,
        onWorld,
        sample,
        injectMouse: mouseCounts,
        injectButton,
        acquire,
        release,
        clear,
        isLocked: () => locked,
        onGrant: () => {},
        onLost: () => {},
    }

    // Mouse and keys are heard on the document and the window, not the canvas: the lock target gets the events while
    // locked, and nothing may be lost when focus sits elsewhere on the page.
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('mouseup', onMouseUp)
    document.addEventListener('wheel', onWheel, { passive: false })
    document.addEventListener('pointerlockchange', onLockChange)
    document.addEventListener('pointerlockerror', onLockError)
    canvas.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clear)
    window.addEventListener('gamepadconnected', onPadConnected)
    window.addEventListener('gamepaddisconnected', onPadDisconnected)

    return api
}
