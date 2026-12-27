// Menus: the title screen, the pause menu, the settings panel and the controls list.
//
// One layout serves all of them: a column on the left (the title or PAUSED, then the choices) and, when asked for,
// one filled panel beside it. The layer itself lets the mouse through, so a click anywhere that is not a control
// reaches the canvas, where input.ts turns it into "let me in": the whole screen is the play button.
//
// Everything is a real button or range input, so Tab, Enter and Space work as the browser provides; the arrow keys
// are added here (up and down walk the rows, left and right change a value or cross between column and panel).
// Escape closes the panel. It does not resume: the browser gives no pointer lock to an Escape press, so Enter on
// RESUME (focused when the menu opens) or a click is the way back in.

import type { Game, Settings } from '../api.ts'
import { SETTINGS_DEFAULTS, SETTINGS_RANGES, cmPer360 } from '../settings.ts'
import { createShiftLog } from './shiftlog.ts'
import { el } from './style.ts'

export type Menus = {
    /** Call once a frame: shows and hides the layer as the game pauses and resumes. Returns true while it is up. */
    frame(): boolean
}

const FPS_CAPS = [0, 60, 120, 144, 165, 240]

type Row = { sync(): void }

export function createMenus(game: Game, root: HTMLElement): Menus {
    const s = game.settings
    const rows: Row[] = []

    const wrap = el('div', 'fw-menu')
    wrap.hidden = true

    // ---- the column ----------------------------------------------------------------------------------------------

    const col = el('div', 'fw-menu-col')

    const titleBlock = el('div', '')
    titleBlock.appendChild(el('div', 'fw-kicker', 'Runner trial'))
    const title = el('h1', 'fw-title')
    title.appendChild(el('b', '', 'Ferro'))
    title.appendChild(el('i', '', 'Wind'))
    title.setAttribute('aria-label', 'Ferrowind')
    titleBlock.appendChild(title)
    titleBlock.appendChild(el('p', 'fw-tagline', 'Momentum is ammunition'))

    // Shown on touch screens only (style.ts): there are no touch controls.
    const touchNote = 'Ferrowind needs a computer with a keyboard and mouse, or a gamepad. It has no touch controls.'
    titleBlock.appendChild(el('p', 'fw-touch-note', touchNote))

    const pauseBlock = el('div', '')
    pauseBlock.appendChild(el('div', 'fw-kicker', 'Ferrowind'))
    pauseBlock.appendChild(el('h1', 'fw-paused', 'Paused'))

    const nav = el('div', 'fw-nav')

    function navButton(label: string, primary: boolean, act: () => void): HTMLButtonElement {
        const b = el('button', primary ? 'fw-btn fw-btn-primary' : 'fw-btn', label)
        b.type = 'button'
        b.addEventListener('click', act)
        // One selection, shared by the keys and the mouse: pointing at a choice selects it.
        b.addEventListener('mouseenter', () => b.focus({ preventScroll: true }))
        nav.appendChild(b)
        return b
    }

    const playButton = navButton('Run', true, () => game.play())
    const restartButton = navButton('Restart', false, () => {
        game.restart()
        game.play()
    })
    const settingsButton = navButton('Settings', false, () => toggle(settingsPanel, settingsButton))
    const controlsButton = navButton('Controls', false, () => toggle(controlsPanel, controlsButton))

    const foot = el('div', 'fw-foot')
    const footAction = el('b', '', 'Enter or click to run')
    foot.appendChild(footAction)
    // The keys a first run needs, on the first screen: the full list is one click away under Controls.
    const legend =
        'WASD move \u00b7 Space jump \u00b7 Shift slide \u00b7 Mouse 2 grapple \u00b7 1-4 weapons \u00b7 Esc pause'
    foot.appendChild(el('div', 'fw-legend', legend))

    col.appendChild(titleBlock)
    col.appendChild(pauseBlock)
    col.appendChild(nav)
    col.appendChild(foot)
    wrap.appendChild(col)

    // ---- settings ------------------------------------------------------------------------------------------------

    const settingsPanel = el('div', 'fw-panel')
    settingsPanel.hidden = true
    settingsPanel.setAttribute('data-interactive', '')
    settingsPanel.appendChild(el('h2', '', 'Settings'))

    function section(name: string): void {
        settingsPanel.appendChild(el('h3', '', name))
    }

    /** Live while dragging (the world behind the menu shows the change), stored when the drag commits. */
    function slider(
        label: string,
        range: readonly [number, number],
        step: number,
        get: () => number,
        set: (v: number) => void,
        format: (v: number) => string,
    ): HTMLInputElement {
        const row = el('label', 'fw-row')
        const input = el('input', 'fw-range')
        const value = el('span', 'fw-row-val')
        input.type = 'range'
        input.min = String(range[0])
        input.max = String(range[1])
        input.step = String(step)
        const show = (): void => {
            const v = get()
            value.textContent = format(v)
            input.style.setProperty('--p', `${(((v - range[0]) / (range[1] - range[0])) * 100).toFixed(1)}%`)
        }
        input.addEventListener('input', () => {
            set(Number(input.value))
            show()
            game.applySettings()
        })
        input.addEventListener('change', () => game.saveSettings())
        row.appendChild(el('span', 'fw-row-name', label))
        row.appendChild(input)
        row.appendChild(value)
        settingsPanel.appendChild(row)
        rows.push({
            sync: () => {
                input.value = String(get())
                show()
            },
        })
        return input
    }

    /** A row of choices; exactly one is pressed. */
    function choice(label: string, names: string[], get: () => number, set: (index: number) => void): void {
        const row = el('div', 'fw-row')
        const group = el('div', 'fw-segs')
        group.setAttribute('role', 'group')
        group.setAttribute('aria-label', label)
        const buttons: HTMLButtonElement[] = []
        const show = (): void => {
            const on = get()
            for (let i = 0; i < buttons.length; i++)
                buttons[i].setAttribute('aria-pressed', i === on ? 'true' : 'false')
        }
        for (let i = 0; i < names.length; i++) {
            const b = el('button', 'fw-seg', names[i])
            b.type = 'button'
            b.addEventListener('click', () => {
                set(i)
                show()
                game.applySettings()
                game.saveSettings()
            })
            buttons.push(b)
            group.appendChild(b)
        }
        row.appendChild(el('span', 'fw-row-name', label))
        row.appendChild(group)
        settingsPanel.appendChild(row)
        rows.push({ sync: show })
    }

    const percent = (v: number): string => `${Math.round(v * 100)}%`
    const onOff = ['Off', 'On']

    section('View')
    slider(
        'FOV, horizontal',
        SETTINGS_RANGES.fovDeg,
        1,
        () => s.fovDeg,
        (v) => {
            s.fovDeg = v
        },
        (v) => `${v.toFixed(0)}\u00b0`,
    )
    slider(
        'Screen shake',
        SETTINGS_RANGES.shake,
        0.05,
        () => s.shake,
        (v) => {
            s.shake = v
        },
        percent,
    )
    slider(
        'View bob',
        SETTINGS_RANGES.viewBob,
        0.05,
        () => s.viewBob,
        (v) => {
            s.viewBob = v
        },
        percent,
    )
    choice(
        'Speedometer',
        onOff,
        () => (s.showSpeed ? 1 : 0),
        (i) => {
            s.showSpeed = i === 1
        },
    )

    section('Mouse')
    const turnNote = el('div', 'fw-row-note')
    slider(
        'Sensitivity',
        SETTINGS_RANGES.sensitivity,
        0.01,
        () => s.sensitivity,
        (v) => {
            s.sensitivity = v
        },
        (v) => {
            // The number players compare between games is the mouse travel for a full turn.
            const at800 = cmPer360(v, 800)
            turnNote.textContent = `${at800.toFixed(1)} cm per turn at 800 DPI, ${(at800 / 2).toFixed(1)} at 1600`
            return v.toFixed(2)
        },
    )
    const turnRow = el('div', 'fw-row')
    turnRow.appendChild(el('span', '', ''))
    turnRow.appendChild(turnNote)
    settingsPanel.appendChild(turnRow)
    choice(
        'Invert Y',
        onOff,
        () => (s.invertY ? 1 : 0),
        (i) => {
            s.invertY = i === 1
        },
    )

    section('Gamepad')
    slider(
        'Turn speed',
        SETTINGS_RANGES.padSensitivity,
        10,
        () => s.padSensitivity,
        (v) => {
            s.padSensitivity = v
        },
        (v) => `${v.toFixed(0)}\u00b0/s`,
    )
    slider(
        'Deadzone',
        SETTINGS_RANGES.padDeadzone,
        0.01,
        () => s.padDeadzone,
        (v) => {
            s.padDeadzone = v
        },
        (v) => v.toFixed(2),
    )

    section('Sound')
    slider(
        'Master',
        SETTINGS_RANGES.masterVolume,
        0.05,
        () => s.masterVolume,
        (v) => {
            s.masterVolume = v
        },
        percent,
    )
    slider(
        'Effects',
        SETTINGS_RANGES.sfxVolume,
        0.05,
        () => s.sfxVolume,
        (v) => {
            s.sfxVolume = v
        },
        percent,
    )
    slider(
        'Music',
        SETTINGS_RANGES.musicVolume,
        0.05,
        () => s.musicVolume,
        (v) => {
            s.musicVolume = v
        },
        percent,
    )

    section('Video')
    choice(
        'Frame cap',
        FPS_CAPS.map((cap) => (cap === 0 ? 'Display' : String(cap))),
        () => FPS_CAPS.indexOf(s.fpsCap),
        (i) => {
            s.fpsCap = FPS_CAPS[i]
        },
    )
    choice(
        'Quality',
        ['Low', 'High'],
        () => (s.quality >= 1 ? 1 : 0),
        (i) => {
            s.quality = i
        },
    )

    function syncRows(): void {
        for (let i = 0; i < rows.length; i++) rows[i].sync()
    }

    function resetSettings(): void {
        const d: Settings = { ...SETTINGS_DEFAULTS }
        Object.assign(s, d)
        syncRows()
        game.applySettings()
        game.saveSettings()
    }

    function linkButton(label: string, act: () => void): HTMLButtonElement {
        const b = el('button', 'fw-link', label)
        b.type = 'button'
        b.addEventListener('click', act)
        return b
    }

    const settingsFoot = el('div', 'fw-panel-foot')
    settingsFoot.appendChild(linkButton('Reset to defaults', resetSettings))
    settingsFoot.appendChild(linkButton('Close', closePanel))
    settingsPanel.appendChild(settingsFoot)
    wrap.appendChild(settingsPanel)

    // ---- controls ------------------------------------------------------------------------------------------------

    const controlsPanel = el('div', 'fw-panel')
    controlsPanel.hidden = true
    controlsPanel.setAttribute('data-interactive', '')
    controlsPanel.appendChild(el('h2', '', 'Controls'))
    const keys = el('dl', 'fw-keys')
    const bindings: [string, string, string][] = [
        ['Move', 'W A S D', 'Left stick'],
        ['Look', 'Mouse', 'Right stick'],
        ['Jump, double jump', 'Space', 'A'],
        ['Slide, crouch', 'Shift or C', 'B or right stick click'],
        ['Fire', 'Mouse 1', 'Right trigger'],
        ['Grapple', 'Mouse 2 or E', 'Left trigger'],
        ['Weapons', '1 2 3 4, wheel', 'Bumpers, D-pad'],
        ['Last weapon', 'Q', 'Y'],
        ['Restart', 'R', 'Back'],
        ['Pause', 'Esc', 'Start'],
        ['Frame readout', 'F3', ''],
    ]
    keys.appendChild(el('dt', 'fw-keys-head', ''))
    keys.appendChild(el('dd', 'fw-keys-head', 'Keyboard and mouse'))
    keys.appendChild(el('dd', 'fw-keys-head', 'Gamepad'))
    for (let i = 0; i < bindings.length; i++) {
        keys.appendChild(el('dt', '', bindings[i][0]))
        keys.appendChild(el('dd', '', bindings[i][1]))
        keys.appendChild(el('dd', '', bindings[i][2]))
    }
    controlsPanel.appendChild(keys)
    controlsPanel.appendChild(el('h3', '', 'Moves'))
    const tips = el('ul', 'fw-tips')
    const moves: [string, string][] = [
        ['Slide', 'Crouch at a run for a burst of speed. Jump out of it to keep the speed: a slide-hop.'],
        ['Hop', 'Press jump just before you land and no speed is lost. Strafe and turn in the air to gain more.'],
        ['Wall-run', 'Jump along a wall and it carries you. Jump again to kick off toward the next one.'],
        ['Mantle', 'Run at a ledge up to chest height above your jump and you climb it without a key.'],
        ['Grapple', 'Hold to reel in, let go to sling. Tap for a tug. It works on enemies too.'],
        ['Stitch', 'Tight while you are fast, loose when you stand. The crosshair shows the real spread.'],
        ['Kickshot', 'The recoil throws you backward: fire down to jump, behind you to boost, ahead to brake.'],
        ['Thumper', 'A shell at your feet launches you for a little health. Direct hits pop enemies up.'],
        ['Lance', 'Hold to charge, release to fire. It hits harder the faster you are moving: watch the pips.'],
    ]
    for (let i = 0; i < moves.length; i++) {
        const li = el('li', '')
        li.appendChild(el('b', '', moves[i][0]))
        li.appendChild(document.createTextNode(` ${moves[i][1]}`))
        tips.appendChild(li)
    }
    controlsPanel.appendChild(tips)
    const controlsFoot = el('div', 'fw-panel-foot')
    controlsFoot.appendChild(el('span', '', ''))
    controlsFoot.appendChild(linkButton('Close', closePanel))
    controlsPanel.appendChild(controlsFoot)
    wrap.appendChild(controlsPanel)

    // ---- the build's stamp, and the shift log under it --------------------------------------------------------------

    const build = el('div', 'fw-build', 'Prototype build')
    const log = createShiftLog()
    if (log !== null) {
        log.button.setAttribute('aria-expanded', 'false')
        log.button.addEventListener('click', () => toggle(log.panel, log.button))
        const logFoot = el('div', 'fw-panel-foot')
        logFoot.appendChild(el('span', '', ''))
        logFoot.appendChild(linkButton('Close', closePanel))
        log.panel.appendChild(logFoot)
        wrap.appendChild(log.panel)
        build.appendChild(log.button)
    }
    wrap.appendChild(build)
    root.appendChild(wrap)

    // ---- panels and focus ------------------------------------------------------------------------------------------

    let openPanel: HTMLElement | null = null
    let openButton: HTMLButtonElement | null = null

    function closePanel(): void {
        if (openPanel === null) return
        openPanel.hidden = true
        wrap.removeAttribute('data-panel')
        const back = openButton
        if (openButton !== null) openButton.setAttribute('aria-expanded', 'false')
        openPanel = null
        openButton = null
        if (back !== null) back.focus({ preventScroll: true })
    }

    function toggle(panel: HTMLElement, button: HTMLButtonElement): void {
        const reopen = openPanel !== panel
        closePanel()
        if (!reopen) return
        if (panel === settingsPanel) syncRows()
        if (panel === log?.panel) log.open()
        panel.hidden = false
        panel.scrollTop = 0
        // While a panel is open the backdrop takes the mouse, so a click beside the panel closes it and stops there.
        wrap.setAttribute('data-panel', '')
        button.setAttribute('aria-expanded', 'true')
        openPanel = panel
        openButton = button
        if (panel === log?.panel) log.list.focus()
    }

    /** The stops an arrow key walks: every control in view, with a choice row counted once (its pressed button). */
    function stops(scope: HTMLElement): HTMLElement[] {
        const out: HTMLElement[] = []
        const all = scope.querySelectorAll('button, input')
        for (let i = 0; i < all.length; i++) {
            const e = all[i]
            if (!(e instanceof HTMLElement) || e.hidden) continue
            if (e.classList.contains('fw-seg')) {
                const group = e.parentElement
                const pressed = group === null ? null : group.querySelector('[aria-pressed="true"]')
                if (pressed === null ? e.previousElementSibling !== null : pressed !== e) continue
            }
            out.push(e)
        }
        // The shift log hangs in the corner, and is the last choice for the arrow keys too.
        if (scope === nav && log !== null) out.push(log.button)
        return out
    }

    function scopeOf(target: Element | null): HTMLElement {
        if (openPanel !== null && target !== null && openPanel.contains(target)) return openPanel
        return nav
    }

    function step(target: Element | null, dir: number): void {
        const list = stops(scopeOf(target))
        if (list.length === 0) return
        // Inside a choice row the focus may sit on a button that is not the pressed one: the row is the stop.
        const group = target !== null && target.classList.contains('fw-seg') ? target.parentElement : null
        let at = -1
        for (let i = 0; i < list.length; i++) {
            if (list[i] === target || (group !== null && list[i].parentElement === group)) at = i
        }
        const next = at < 0 ? (dir > 0 ? 0 : list.length - 1) : (at + dir + list.length) % list.length
        list[next].focus()
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (wrap.hidden || e.ctrlKey || e.metaKey || e.altKey) return
        const target = document.activeElement
        const inMenu = target !== null && wrap.contains(target)
        switch (e.code) {
            case 'Escape':
                if (openPanel !== null) closePanel()
                // Back on the first choice, so the next Enter runs instead of reopening the panel just closed.
                playButton.focus({ preventScroll: true })
                break
            case 'ArrowDown':
            case 'ArrowUp':
                // The shift log's page scrolls under them.
                if (target !== null && target === log?.list) break
                // On a slider the browser would change the value: here these two only ever move between rows.
                e.preventDefault()
                step(inMenu ? target : null, e.code === 'ArrowDown' ? 1 : -1)
                break
            case 'ArrowLeft':
            case 'ArrowRight': {
                if (!inMenu || target === null) break
                const dir = e.code === 'ArrowRight' ? 1 : -1
                if (target.classList.contains('fw-seg')) {
                    const to = dir > 0 ? target.nextElementSibling : target.previousElementSibling
                    if (to instanceof HTMLButtonElement) {
                        to.focus()
                        to.click()
                    }
                    e.preventDefault()
                } else if ((nav.contains(target) || target === openButton) && dir > 0 && openPanel !== null) {
                    const list = stops(openPanel)
                    if (list.length > 0) list[0].focus()
                    e.preventDefault()
                } else if (dir < 0 && openButton !== null && !(target instanceof HTMLInputElement)) {
                    if (openPanel !== null && openPanel.contains(target)) openButton.focus()
                    e.preventDefault()
                }
                break
            }
            default:
                break
        }
    }

    window.addEventListener('keydown', onKeyDown)
    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap && openPanel !== null) closePanel()
    })

    // ---- show and hide -------------------------------------------------------------------------------------------

    let shown = false
    let started = false

    function show(): void {
        titleBlock.hidden = started
        pauseBlock.hidden = !started
        restartButton.hidden = !started
        playButton.textContent = started ? 'Resume' : 'Run'
        footAction.textContent = started ? 'Enter or click to resume' : 'Enter or click to run'
        wrap.hidden = false
        playButton.focus({ preventScroll: true })
    }

    function hide(): void {
        closePanel()
        wrap.hidden = true
        // A button that kept the focus would take the next Space as a click: the jump key belongs to the game.
        const active = document.activeElement
        if (active instanceof HTMLElement && wrap.contains(active)) active.blur()
    }

    function frame(): boolean {
        if (!game.paused) started = true
        // Tools drive ?auto=1 with no one at the keys: nothing may ever cover their frame.
        const want = game.paused && !game.auto
        if (want !== shown) {
            shown = want
            if (want) show()
            else hide()
        }
        return shown
    }

    return { frame }
}
