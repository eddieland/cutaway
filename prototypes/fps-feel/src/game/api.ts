// The contract between the browser-side modules. main.ts owns the loop and the Game object; every other module
// exports one `create*(game): System` and talks to the rest only through Game, the World and simulation events.

import type * as THREE from 'three'

import type { InputCmd, SimEvent, World } from '../sim/types.ts'

export type Settings = {
    fovDeg: number // horizontal field of view at 16:9, degrees (default 105, range 80..130)
    sensitivity: number // degrees of turn per mouse count x 100 (default 2.2 means 0.022 deg/count x 1.0)
    invertY: boolean
    masterVolume: number // 0..1
    musicVolume: number
    sfxVolume: number
    shake: number // 0..1 scale on screen shake and view kick
    viewBob: number // 0..1
    fpsCap: number // 0 = uncapped (display rate), otherwise a cap in Hz
    padSensitivity: number // degrees per second at full stick
    padDeadzone: number // 0..0.5 radial
    quality: number // 0 low, 1 high: shadows, bloom and particle counts
    showSpeed: boolean
}

/** Per-rendered-frame values, written by main.ts before the systems run. */
export type Frame = {
    dt: number // real seconds since the previous rendered frame
    time: number // real seconds since boot
    alpha: number // 0..1: how far between the previous and the current simulation tick this frame is drawn
}

export type Game = {
    canvas: HTMLCanvasElement
    hud: HTMLElement // root for DOM overlays, sits above the canvas
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    /** First-person layer: drawn after the world with the depth buffer cleared, with its own fixed field of view. */
    viewScene: THREE.Scene
    viewCamera: THREE.PerspectiveCamera
    settings: Settings
    world: World
    localActor: number // id of the actor the camera rides
    viewYaw: number // live view angles from input, applied at render rate (never interpolated)
    viewPitch: number
    lastCmd: InputCmd // the command sent on the most recent tick
    frame: Frame
    paused: boolean
    /** `?auto=1`: started in play with no menu and no pointer lock (capture and latency tools). */
    auto: boolean
    /** `?quiet=1`: audio stays silent and never creates a context. */
    quiet: boolean
    /** Scale on the simulation clock this frame: 1 normally, below 1 during hit stop. Frame.dt stays real time. */
    timeScale: number
    /** True while the pointer is locked with raw input (no operating system acceleration). */
    rawMouse: boolean
    /** Offsets the camera rig adds on top of the view angles (recoil kick, shake), read by the viewmodel. */
    kickPitch: number
    kickYaw: number
    kickRoll: number
    /** Written by the camera rig every frame for the post stack: 0..1 with speed, on the FOV kick's smoothed curve. */
    fxSpeed: number
    /** Written by the camera rig: 0..1 lens stress that spikes on damage and nearby explosions, then decays. */
    fxChroma: number
    saveSettings(): void
    /** Tell every system that settings changed (the settings menu calls this after writing game.settings). */
    applySettings(): void
    /** Enter play: lock the pointer (when not in ?auto mode), unpause, resume audio. Call from a click or key. */
    play(): void
    pause(): void
    /** Fresh world with the same options. */
    restart(): void
    /** Replace the world (restart, mode change). Calls every system's onWorld. */
    setWorld(world: World): void
}

export type System = {
    /** Called once per simulation event, right after the tick that produced it. */
    onEvent?(e: SimEvent): void
    /** Called after every simulation tick. */
    onTick?(): void
    /** Called once per rendered frame, in registration order, before the renderer draws. */
    frame?(f: Frame): void
    /** The world was replaced: drop anything that referred to the old one. */
    onWorld?(): void
    resize?(width: number, height: number): void
    settingsChanged?(): void
}
