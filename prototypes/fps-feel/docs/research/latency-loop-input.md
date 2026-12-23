# Research: Input latency and the frame loop in a browser movement FPS: fixed-step sim with interpolation, render-rate view angles, raw mouse, gamepad curves, sensitivity/FOV conventions, GC and shader stalls, WebAudio latency, and automated input-to-photon measurement

## Principles

- Fix Your Timestep (Glenn Fiedler) [recalled]: advance the simulation only in fixed dt steps drawn from an accumulator
  of real frame time, clamp the frame time so a hitch cannot start a 'spiral of death', and render a blend of the
  previous and current state with alpha = accumulator / dt.
- Quake III Arena source (cl_input.c, bg_pmove.c) [read]: the mouse changes cl.viewangles directly on the client every
  frame (viewangles[YAW] -= m_yaw * mx), and the movement code only receives the resulting absolute angles in each
  command, so aim is never quantised to or delayed by the physics step. Do the same: yaw/pitch live in the input layer
  at render rate, the tick just samples them.
- Quake III Arena (bg_pmove.c Pmove, pmove_fixed/pmove_msec) [read]: a long move is chopped into bounded sub-steps 'to
  prevent framerate dependent behavior'; variable-step movement is where Quake's famous fps-dependent jump heights came
  from [recalled], so a deterministic game must use one constant step everywhere, including bots and replays.
- Quake III Arena (CL_KeyState) [read]: key state is sampled sub-frame, as the fraction of the frame the key was
  actually held (msec held / frame_msec), so short taps are never lost between samples; our equivalent is latched
  press/release edges plus held-fraction per tick.
- Counter-Strike 2 sub-tick and Overwatch 'high precision mouse input' [recalled]: a shot must use the view angles at
  the instant of the click, not the angles at the next tick, otherwise a fast flick lands several degrees off what the
  player saw.
- W3C Pointer Lock 2.0 [read]: with unadjustedMovement: true 'the event coordinates will not be affected by the
  underlying platform behaviors such as mouse acceleration'; if the platform lacks it the promise rejects with
  NotSupportedError, so always fall back to a plain requestPointerLock().
- W3C Pointer Events 3 [read]: pointermove may be aligned to the display refresh and carries the individual samples in
  getCoalescedEvents(); pointerrawupdate is dispatched 'as soon as possible' but the spec warns a listener 'might
  negatively impact the performance of the web page', so use it only if you need sub-frame timestamps.
- W3C Gamepad [read]: there are no axis or button events, getGamepads() returns a snapshot (empty until a gamepad user
  gesture), axes are normalised to [-1, 1] with -1 = forward/left and buttons to [0, 1]; poll exactly once per rAF frame
  and integrate stick look at render rate.
- Thumbstick dead zones (Josh Sutphin, 'Doing Thumbstick Dead Zones Right') [recalled]: use a scaled radial deadzone
  (remap magnitude from [inner, outer] to [0, 1] and keep direction), never per-axis deadzones, then apply an exponent
  curve; per-axis zones snap aim to the cardinals.
- Web Audio API 1.1 [read]: latencyHint defaults to 'interactive', the actual figure is exposed as baseLatency (spec
  example: double-buffered 128-frame quanta at 44.1 kHz = 5.8 ms) plus platform outputLatency; start one-shot sounds
  immediately at currentTime from prerendered buffers, and reserve lookahead scheduling ('A Tale of Two Clocks', Chris
  Wilson [recalled]) for music.
- Quake III Arena (cg_view.c CG_CalcFov, cg_fov default 90) [read]: FOV is authored as horizontal degrees and the
  vertical angle is derived from the viewport; the modern 'hor+' convention keeps the 4:3-derived vertical FOV fixed so
  wider screens see more, which maps directly onto three.js because PerspectiveCamera.fov is vertical [read from
  installed r187].
- 'How to make your game run at 60fps' (Tyler Glaiel) [recalled; title seen in search results]: rAF deltas jitter around
  the true refresh interval, so snap the measured delta to the nearest multiple of the refresh period before feeding the
  accumulator, otherwise ticks-per-frame beats (0,2,1,1...) and motion stutters even at a perfect frame rate.

## Numbers

- **Fixed sim step (recommended)**: SIM_HZ = 120, dt = 1/120 s = 8.333 ms. Divides 60 (2 ticks/frame) and 240 (1 tick
  every other frame) exactly; 144 Hz needs interpolation. Consider 240 Hz (4.167 ms) if headless bot throughput allows:
  it halves the worst-case tick wait. (Recommendation; anchored on Quake III pmove_msec default 8 ms (125 Hz) in
  cg_main.c [read])
- **Reference loop constants**: Fiedler's article uses dt = 0.01 s (100 Hz) and clamps frameTime to 0.25 s. Quake III
  clamps one move to 200 ms and chops it into <= 66 ms sub-steps (or pmove_msec = 8 ms when pmove_fixed). Our default:
  clamp frame delta to 0.1 s and run at most 8 ticks per frame; on visibilitychange/pointer-lock resume reset lastTime
  and accumulator. (Fix Your Timestep [recalled]; bg_pmove.c lines 1896-1900 and 2042-2056 [read])
- **Interpolation alpha**: alpha = accumulator / dt in [0,1); renderPos = prev + (curr - prev) * alpha. Adds 0 to 1 tick
  of positional latency (avg ~4.2 ms at 120 Hz). View angles are NOT interpolated: use the live values. On
  teleport/respawn set prev = curr. (Fix Your Timestep [recalled])
- **Frame budgets**: 60 Hz = 16.67 ms, 120 Hz = 8.33 ms, 144 Hz = 6.94 ms, 240 Hz = 4.17 ms. rAF fires once per display
  refresh, so 'unlocked' means no internal cap; you cannot exceed the monitor's refresh through rAF. (Arithmetic; rAF
  behavior [recalled])
- **Delta snapping tolerance**: Estimate refresh period as the median of the first ~30 rAF deltas; if |delta - k *
  period| < 0.3 ms for integer k in 1..4, use k * period. Use the rAF callback timestamp, not performance.now(), as the
  frame time. (Tyler Glaiel write-up [recalled])
- **Mouse yaw/pitch scale (Quake/Source convention)**: degrees per count = 0.022 * sensitivity (m_yaw = m_pitch =
  0.022). Quake III default sensitivity 5, cl_mouseAccel 0. No dt multiplication: counts are already a displacement.
  (Quake III cl_main.c lines 2308-2331, cl_input.c lines 437-462 [read])
- **cm/360 formula and defaults**: cm/360 = 360 / (degPerCount * DPI) * 2.54. Recommended default sensitivity 2.0 (0.044
  deg/count): 8182 counts per turn = 26.0 cm/360 at 800 DPI (13.0 cm at 1600). Quake default 5 at 400 DPI = 20.8 cm/360.
  Slider range 0.2 to 10 with 0.01 steps, plus a DPI field so the menu shows cm/360. (Computed from Quake III m_yaw
  [read]; typical player range 20-45 cm/360 [recalled])
- **Pitch clamp**: Clamp pitch to +/-89 degrees (Quake III clamps to +/-16000 of 65536 units = +/-87.9 degrees).
  three.js: camera.rotation.order = 'YXZ'; yaw -= dx * k; pitch -= dy * k (invert-Y option flips sign); wrap yaw to
  [-pi, pi). (bg_pmove.c PM_UpdateViewAngles lines 1814-1819 [read]; Euler order [recalled])
- **FOV convention and conversion**: Setting = horizontal FOV at 4:3 (Quake cg_fov default 90, clamped 1..160). vFov =
  2 * atan(tan(hFov43 / 2) * 3/4); set camera.fov = vFov (three's fov is vertical degrees). Examples: 90 -> vFov 73.74
  (106.26 horizontal at 16:9); 95 -> 78.6 (111.0 at 16:9); 100 -> 83.58 (115.6 at 16:9); 110 -> 93.9. Recommended
  default 95, slider 70..120. (Quake III cg_view.c lines 484-526 and cg_main.c line 212 [read]; three r187
  PerspectiveCamera.js [read]; arithmetic)
- **Zoom / FOV-kick sensitivity scale**: Quake III: zoomSensitivity = fov_y / 75 (cg_zoomfov default 22.5). Better:
  multiply sensitivity by tan(zoomFov / 2) / tan(baseFov / 2) so on-screen motion per count is matched at the crosshair.
  Speed-based FOV kick (purely visual) should NOT change sensitivity. (cg_view.c line 549, cg_main.c line 211 [read];
  focal-length scaling [recalled])
- **Stick deadzones**: Scaled radial: inner 0.12 (look stick), 0.15 (move stick), outer 0.95; trigger press threshold
  0.12 (hair trigger option 0.05), release hysteresis 0.08. Reference: XInput constants left 7849/32767 = 0.24, right
  8689/32767 = 0.265, trigger 30/255 = 0.118 (generous; modern shooters ship lower). (Sutphin dead-zone article and
  XInput.h constants [recalled])
- **Stick response curve and turn rates**: out = mag^1.8 (expose 1.0..3.0). Full-deflection yaw 240 deg/s, pitch 150
  deg/s. Aim acceleration: when mag > 0.92 for 0.15 s, ramp in +180 deg/s extra yaw (+60 pitch) over 0.33 s, drop
  instantly on release. Quake's keyboard turn cl_yawspeed/cl_pitchspeed = 140 deg/s is a floor, not a target.
  (Apex/Titanfall advanced look controls and Halo-style ramp [recalled, values are starting points]; cl_main.c lines
  2300-2301 [read])
- **Aim assist (gamepad only)**: Off for mouse. Friction: scale look rate by 0.6 inside a 2.5 degree cone, blending out
  to 1.0 at 5 degrees, max range ~40 m. Rotational assist: at most 30% of target angular velocity and only while the
  look or move stick is deflected. Never snaps. Flag time-trial runs made with it on. (Halo/Titanfall-style reticle
  friction and adhesion [recalled]; values are starting points)
- **Standard Gamepad mapping**: axes[0,1] left stick, axes[2,3] right stick (up = -1); buttons 0 A, 1 B, 2 X, 3 Y, 4 LB,
  5 RB, 6 LT, 7 RT (analog .value 0..1), 8 back, 9 start, 10 L3, 11 R3, 12-15 d-pad. (W3C Gamepad spec, normalisation
  rules [read]; index table [recalled])
- **Web Audio latency**: new AudioContext({ latencyHint: 'interactive' }) (also the default). Render quantum 128
  frames = 2.67 ms at 48 kHz; spec example baseLatency = 2 * 128 / 44100 = 5.8 ms. Log ctx.baseLatency and
  ctx.outputLatency in the debug HUD. Typical outputLatency 10-40 ms wired, 100-200 ms Bluetooth. Voice cap ~32, master
  limiter. (Web Audio API 1.1 [read]; platform figures [recalled])
- **Input-to-photon targets, in rAF frames (app-internal)**: Look: 0 (movement delivered before rAF N is in frame N's
  camera). Fire flash/recoil/sound: <= 1 frame at 60-144 Hz, <= 2 at 240 Hz with a 120 Hz sim (1 tick wait + render).
  Move start: <= 1 tick + 1 frame. Report median and max over >= 200 injections; fail CI if look > 0 or fire max > 2.
  (Derived from the loop design above)
- **three.js r187 context facts**: WebGLRenderer forwards only alpha, depth, stencil, antialias, premultipliedAlpha,
  preserveDrawingBuffer, powerPreference, failIfMajorPerformanceCaveat. 'desynchronized' is not forwarded: create the
  context yourself (canvas.getContext('webgl2', { desynchronized: true, antialias, powerPreference: 'high-performance',
  alpha: false, stencil: false })) and pass { canvas, context }. renderer.compileAsync(scene, camera) exists and uses
  KHR_parallel_shader_compile. (Installed node_modules/three 0.187.0, src/renderers/WebGLRenderer.js lines 390-399 and
  1505-1560 [read])
- **Render defaults**: powerPreference 'high-performance'; antialias true by default with a menu toggle (needs context
  re-creation/reload); pixel ratio = min(devicePixelRatio, 1) on desktop by default with a 0.5-2.0 render-scale slider;
  desynchronized: true as a hint, then read gl.getContextAttributes().desynchronized to see if it was honored.
  (Recommendation; desynchronized low-latency canvas hint [recalled])
- **Quake III timing references**: com_maxfps default 85, cl_maxpackets 30, pmove_msec 8, m_filter (average of last two
  frames' mouse deltas) optional. Do not ship mouse smoothing on by default. (common.c line 2419, cl_main.c lines 2304
  and 2336-2338, cl_input.c lines 426-431 [read])

## Must-haves

- One rAF callback in this exact order: (1) drain accumulated mouse deltas and poll the gamepad once, updating live
  yaw/pitch; (2) add snapped, clamped frame delta to the accumulator and run 0..N fixed ticks, each consuming a command
  built from latched inputs; (3) dispatch sim events to audio and effects immediately; (4) set the camera from LIVE
  yaw/pitch plus interpolated position (alpha = accumulator / dt); (5) render. Nothing else schedules work.
- View angles applied at render rate, never at tick rate: mouse counts and stick rates update yaw/pitch in the input
  layer every frame; each tick's command carries absolute, quantized yaw/pitch (for example Math.fround or int16 turns)
  so live play, bots, ghosts and replays feed the sim bit-identical values.
- Sub-tick fire angles: on mousedown/trigger edge, snapshot the current live yaw/pitch into the next command as
  fireYaw/firePitch, and have the sim use those for the shot direction rather than the tick-time angles.
- Latched input edges: event handlers set 'pressed since last tick' and 'released since last tick' bits (jump, fire,
  slide, grapple) that the next tick consumes, so a tap shorter than one tick or one frame is never dropped; keep held
  state separately and clear everything on blur and pointer-lock exit.
- Pointer lock with raw input and fallback: on a user click call canvas.requestPointerLock({ unadjustedMovement: true
  }); if the returned promise rejects with NotSupportedError (or nothing is returned) call requestPointerLock() without
  options; show in the settings whether raw input is active. Accumulate movementX/movementY from document 'mousemove'
  while locked; do not scale by devicePixelRatio or dt.
- Headless deterministic sim API with no DOM or three imports: step(state, cmd) at fixed dt, seeded RNG, no
  Date.now/performance.now/Math.random inside; the browser loop and the bot runner both call the same step, and
  prev/curr state copies for interpolation live outside the sim.
- Presentation-only effects (view bob, recoil kick, screen shake, FOV kick, viewmodel sway, weapon springs) run at
  render rate with frame dt using framerate-independent forms (1 - exp(-k * dt) or fixed sub-steps) and never write back
  into sim state.
- Zero per-frame allocation in sim and render hot paths: struct-of-arrays typed arrays for entities, pooled
  projectiles/particles/decals/audio voices, module-level scratch Vector3/Quaternion/Matrix4, no closures/array
  methods/spread/template strings per frame; HUD text written only when its value changes and at most ~10 Hz.
- Warm-up before the first playable frame: build every material, light and effect variant, call await
  renderer.compileAsync(scene, camera) behind the loading screen, then render one hidden frame with every pooled effect
  visible so buffers and textures upload; keep light count, fog and shadow settings constant at runtime and toggle
  .visible instead of adding/removing objects.
- Audio: create/resume one AudioContext({ latencyHint: 'interactive' }) on the first click, prerender all synthesized
  sounds to AudioBuffers at load, and trigger weapon/hit sounds with start(0) in the same rAF callback that ran the
  tick; pool gain/panner chains.
- Gamepad path: poll navigator.getGamepads() once per frame, scaled radial deadzone, exponent curve, turn-rate
  integration with frame dt, extra-yaw ramp, analog triggers with hysteresis; aim assist is gamepad-only, clearly
  labelled, off by default for time trials or flagged on the run.
- Settings that take effect live: sensitivity (Quake scale, with cm/360 readout from a DPI field), invert Y, FOV as
  4:3-based horizontal degrees converted to vertical for the camera, stick deadzone/curve/turn rates, render scale;
  persisted in localStorage.
- Automated input-to-photon test hook: window.__feel = { inject(type, payload), frameIndex, log } that routes through
  the same handlers as real events, stamps the injection frame, and after each render records the first frame in which
  (a) the camera quaternion changed and (b) a gl.readPixels 1x1 probe under a debug marker changed; a Playwright script
  reports frames-to-photon for look, fire and move-start.
- Debug overlay (toggle key): frame time graph, ticks run this frame, alpha, accumulator, measured refresh rate,
  raw-input active flag, baseLatency/outputLatency, and a GC/long-frame counter (frames over 1.5x the refresh period).

## Pitfalls

- Applying mouse look inside the fixed tick (or interpolating view angles) makes aim feel rubbery and adds up to one
  tick plus one frame of latency; only position is interpolated.
- Multiplying mouse deltas by dt makes sensitivity framerate-dependent; mouse counts are displacement. Stick input is a
  rate and DOES need frame dt.
- Default crouch/slide on Ctrl is dangerous in a browser: Ctrl+W closes the tab and Ctrl+S/D trigger browser actions,
  and they cannot be blocked outside fullscreen Keyboard Lock (Chrome only) [recalled]. Bind slide to Shift or C by
  default, use event.code not event.key, and ignore event.repeat.
- Esc always exits pointer lock and cannot be intercepted; treat pointerlockchange as pause. Chrome refuses an immediate
  re-lock after an Esc exit (roughly a one second cool-down) [recalled], so re-lock only from a fresh click and handle
  the rejection.
- requestPointerLock returned undefined in older browsers and a promise in newer ones; code that assumes a promise
  throws. unadjustedMovement support varies by OS (historically missing on Linux) [recalled], so the fallback path must
  be tested.
- Without raw input, OS pointer acceleration ('enhance pointer precision') is baked into movementX and some Chromium
  builds have produced occasional huge movement spikes in pointer lock [recalled]; consider discarding a single event
  whose magnitude is wildly out of family when raw input is off.
- Summing event.movementX and also summing getCoalescedEvents() double-counts: the parent event is already the
  accumulation. Use one or the other.
- pointerrawupdate with a 4-8 kHz mouse can flood the main thread (the spec itself warns about performance); do not
  enable it by default. It is also Chrome-only and secure-context-only [read for the secure context, recalled for
  support].
- Timer jitter makes ticks-per-frame beat even at a steady frame rate; without delta snapping, 120 Hz sim on a 60 Hz
  display runs 1,3,2,2 ticks and stutters visibly.
- Unbounded catch-up after a tab switch or a long GC causes the spiral of death or a physics lurch; clamp the frame
  delta and cap ticks per frame, and reset timing on visibility/lock changes.
- Interpolating across teleports, respawns or grapple snaps smears the camera through the world; set prev = curr on
  discontinuities.
- First-use shader compilation hitches (tens to hundreds of ms on ANGLE/D3D) the first time a muzzle flash, explosion or
  enemy material appears; changing the number of lights or toggling fog/shadows recompiles every lit material mid-game.
- At 240 Hz the budget is 4.17 ms, so even a 1-2 ms minor GC is a visible hitch; navigator.getGamepads() and DOM event
  objects allocate unavoidably, so everything you control must not.
- desynchronized: true is only a hint, is ignored on many platforms, can tear, and three's WebGLRenderer does not
  forward it (r187); antialias cannot be changed after context creation. Do not promise latency gains from it without
  measuring.
- three.js PerspectiveCamera.fov is vertical; feeding it the player's horizontal '90' gives a fisheye view. Also keep
  the vertical FOV fixed on resize (hor+), do not re-derive from the current aspect.
- Headless Chromium uses a software renderer and a 60 Hz rAF: it can prove latency in frames and catch regressions, but
  says nothing about real milliseconds, compositor latency or display lag. Report frames, not ms, and say so.
- Pointer lock may not be grantable in headless runs; the test hook must inject below the lock check (synthetic
  MouseEvent with movementX in its init dict, or a direct inject call), otherwise the latency test silently measures
  nothing.
- Safari caps rAF at 60 Hz on high-refresh displays by default and has lagged on getCoalescedEvents/unadjustedMovement
  [recalled]; feature-detect everything and target Chrome/Edge first.
- Aim assist that moves the camera with no stick input, or that is applied silently to mouse users or to ranked
  time-trial ghosts, reads as the game playing itself; apply it in the input layer before the command is recorded so
  replays stay deterministic and honest.
- Fetch notes: gabrielgambetta.com and gafferongames.com were blocked by this session's network policy (HTTP 403 from
  the proxy), so the Fiedler and Gambetta material here is from memory, not a fresh read.

## Sources

- [read] W3C Pointer Lock 2.0, https://www.w3.org/TR/pointerlock-2/ (unadjustedMovement semantics, NotSupportedError
  rejection, movementX/Y in MouseEventInit)
- [read] W3C Pointer Events Level 3, https://www.w3.org/TR/pointerevents3/ (pointerrawupdate section 4.2.5, coalesced
  events section 10, getCoalescedEvents secure-context)
- [read] W3C Gamepad, https://www.w3.org/TR/gamepad/ (axis and button normalisation, getGamepads snapshot, user-gesture
  gating, timestamp)
- [read] W3C Web Audio API 1.1, https://www.w3.org/TR/webaudio/ (latencyHint default 'interactive', baseLatency example,
  outputLatency, render quantum 128)
- [read] id Software, Quake III Arena, code/client/cl_input.c (CL_MouseMove, CL_KeyState, CL_AdjustAngles),
  https://github.com/id-Software/Quake-III-Arena
- [read] id Software, Quake III Arena, code/client/cl_main.c (sensitivity 5, m_yaw/m_pitch 0.022, cl_mouseAccel 0,
  m_filter, cl_yawspeed 140, cl_maxpackets 30)
- [read] id Software, Quake III Arena, code/game/bg_pmove.c (PM_UpdateViewAngles pitch clamp, Pmove sub-step chopping,
  200 ms clamp)
- [read] id Software, Quake III Arena, code/cgame/cg_view.c and cg_main.c (CG_CalcFov, cg_fov 90, cg_zoomfov 22.5,
  zoomSensitivity = fov_y / 75, pmove_msec 8)
- [read] id Software, Quake III Arena, code/qcommon/common.c (com_maxfps 85)
- [read] Installed three.js 0.187.0 in /home/user/cutaway/node_modules/three: src/renderers/WebGLRenderer.js (context
  attributes, compileAsync, initTexture) and src/cameras/PerspectiveCamera.js (fov is vertical)
- [recalled] Glenn Fiedler, 'Fix Your Timestep!', https://gafferongames.com/post/fix_your_timestep/ (host blocked here;
  one web search confirmed the accumulator, alpha = accumulator / dt and spiral-of-death framing)
- [recalled] Gabriel Gambetta, 'Fast-Paced Multiplayer' series (client-side prediction, entity interpolation),
  https://www.gabrielgambetta.com/client-server-game-architecture.html (host blocked here; only relevant by analogy
  since this game is single-player)
- [recalled] Tyler Glaiel, 'How to make your game run at 60fps',
  https://medium.com/@tglaiel/how-to-make-your-game-run-at-60fps-24c61210fe75 (delta snapping; URL seen in search
  results, article not opened)
- [recalled] Jakub Tomsu, 'Input in fixed timestep', https://jakubtomsu.github.io/posts/input_in_fixed_timestep (URL
  seen in search results, article not opened)
- [recalled] Josh Sutphin, 'Doing Thumbstick Dead Zones Right' (scaled radial deadzone)
- [recalled] Microsoft XInput.h deadzone constants (7849, 8689, trigger threshold 30)
- [recalled] Chris Wilson, 'A Tale of Two Clocks' (Web Audio lookahead scheduling)
- [recalled] Chrome developer write-ups: 'Aligning Input Events' (rAF-aligned mousemove) and 'Low-latency rendering with
  the desynchronized hint'
- [recalled] Valve Counter-Strike 2 sub-tick explanation and Blizzard Overwatch 'high precision mouse input' option
- [recalled] Respawn Apex Legends / Titanfall 2 advanced look controls and Bungie/343 Halo aim-assist descriptions
  (friction, adhesion, extra-yaw ramp)
