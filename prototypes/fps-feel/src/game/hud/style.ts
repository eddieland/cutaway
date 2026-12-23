// The HUD's stylesheet, injected once from TypeScript so the single-file build needs no extra asset, and a tiny
// element helper. The look follows docs/ART.md ("HUD"): condensed capitals, tabular figures, bone ink with a dark
// two pixel outline, lines and type only during play, one filled panel in menus, gold as the single accent.
// Reserved hues keep their meaning: vermilion hurts, magenta is the grapple, verdigris is the wall-run.
//
// Everything is sized in em from the root's font size, which hud.ts sets from the viewport: one number scales it all.

export const BONE = '#F2EBDD'
export const INK = '#10131A'
export const GOLD = '#FFD24A'
export const VERMILION = '#FF3B1F'
export const MAGENTA = '#FF3DCB'
export const VERDIGRIS = '#19C2A8'
/** Indexed by WEAPON_*: Stitch, Kickshot, Thumper, Lance (docs/ART.md). */
export const WEAPON_ACCENTS = ['#9FE8FF', '#FFB347', '#9A7BFF', '#4D7CFF']

const STYLE_ID = 'fw-hud-style'

const CSS = `
.fw {
    --bone: ${BONE};
    --ink: ${INK};
    --accent: ${GOLD};
    --hurt: ${VERMILION};
    --dim: rgb(242 235 221 / 80%);
    /* Bone type over a bone wall: two pixels of ink all round, then a soft pool of it, carry the glyph. */
    --outline: 2px 0 var(--ink), -2px 0 var(--ink), 0 2px var(--ink), 0 -2px var(--ink),
        1.5px 1.5px var(--ink), -1.5px 1.5px var(--ink), 1.5px -1.5px var(--ink), -1.5px -1.5px var(--ink),
        0 0 0.4em rgb(16 19 26 / 75%);
    position: absolute;
    inset: 0;
    overflow: hidden;
    color: var(--bone);
    font: 600 14px/1.2 Bahnschrift, 'DIN Condensed', 'Roboto Condensed', 'Arial Narrow', sans-serif;
    font-stretch: condensed;
    font-variant-numeric: tabular-nums lining-nums;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-shadow: var(--outline);
}
.fw [hidden] { display: none !important; }
.fw-play, .fw-layer { position: absolute; inset: 0; pointer-events: none; }
.fw-reticle { position: absolute; display: block; }

/* ---- speed: the hero number, right under the crosshair ---- */
.fw-speed { position: absolute; left: 50%; top: calc(50% + 6.4em); width: 14em; margin-left: -7em; text-align: center; }
/* No transition on the tier colors: crossing a tier snaps, and a still frame always shows the tier it is in. */
.fw-speed-num { position: relative; display: inline-block; font-size: 2em; line-height: 1; letter-spacing: 0.04em; }
.fw-speed-unit { position: absolute; left: 100%; bottom: 0.45em; margin-left: 0.7em; font-size: 0.34em;
    color: var(--bone); opacity: 0.7; letter-spacing: 0.2em; }
.fw-speed-bar { position: relative; height: 2px; margin: 0.45em 0.5em 0; background: rgb(16 19 26 / 45%);
    box-shadow: 0 0 0 1px rgb(16 19 26 / 45%); }
.fw-speed-fill { position: absolute; inset: -1px 0; transform-origin: 0 50%; transform: scaleX(0);
    background: rgb(242 235 221 / 75%); }
.fw-speed-tick { position: absolute; top: 3px; width: 1px; height: 5px; background: var(--bone);
    box-shadow: 0 0 0 1px rgb(16 19 26 / 45%); opacity: 0.8; }
.fw-speed[data-tier='1'] .fw-speed-fill { background: var(--bone); }
.fw-speed[data-tier='2'] .fw-speed-fill { background: #FFE9B0; }
.fw-speed[data-tier='2'] .fw-speed-num { color: #FFE9B0; }
.fw-speed[data-tier='3'] .fw-speed-fill { background: var(--accent); }
.fw-speed[data-tier='3'] .fw-speed-num { color: var(--accent); }
.fw-speed[data-tier='4'] .fw-speed-fill { background: #FFF6DC; box-shadow: 0 0 0.5em var(--accent); }
.fw-speed[data-tier='4'] .fw-speed-num { color: #FFF6DC;
    text-shadow: var(--outline), 0 0 0.5em rgb(255 210 74 / 85%); }

/* ---- movement callouts: three fixed slots, so a line never pushes another ---- */
.fw-feed { position: absolute; left: 50%; top: calc(50% + 10.6em); width: 24em; margin-left: -12em; height: 4.4em; }
.fw-feed-line { position: absolute; left: 0; right: 0; height: 1.4em; text-align: center; font-size: 0.92em;
    letter-spacing: 0.16em; opacity: 0; will-change: opacity, transform; }
.fw-feed-line[data-hot='1'] { color: var(--accent); }

/* ---- health and ammo: a number over a thin line ---- */
.fw-stat { position: absolute; bottom: 2.4em; width: 13em; }
.fw-health { left: 2.8em; }
.fw-ammo { right: 2.8em; text-align: right; --wa: var(--bone); }
.fw-stat-label { font-size: 0.95em; letter-spacing: 0.24em; color: var(--dim); }
.fw-ammo .fw-stat-label { color: var(--wa); }
.fw-stat-num { font-size: 3.1em; line-height: 0.95; letter-spacing: 0.02em; }
.fw-stat-line { position: relative; height: 2px; margin-top: 0.35em; background: rgb(16 19 26 / 45%);
    box-shadow: 0 0 0 1px rgb(16 19 26 / 45%); }
.fw-stat-fill { position: absolute; inset: -1px 0; transform-origin: 0 50%; background: var(--bone); }
.fw-ammo .fw-stat-fill { transform-origin: 100% 50%; background: var(--wa); }
.fw-health[data-low='1'] .fw-stat-num, .fw-health[data-low='1'] .fw-stat-label { color: var(--hurt); }
.fw-health[data-low='1'] .fw-stat-fill { background: var(--hurt); }
.fw-ammo[data-empty='1'] .fw-stat-num { color: var(--dim); }
.fw-ammo[data-dry='1'] .fw-stat-num { animation: fw-dry 0.24s steps(2, jump-none) 1; }
.fw-slots { display: flex; justify-content: flex-end; gap: 1.1em; margin-top: 0.7em; font-size: 0.95em; }
.fw-slot { position: relative; padding-bottom: 0.3em; color: var(--dim); white-space: nowrap; }
.fw-slot-key { opacity: 0.6; margin-right: 0.45em; }
.fw-slot::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--sa);
    opacity: 0.35; box-shadow: 0 0 0 1px rgb(16 19 26 / 45%); }
.fw-slot[data-on='1'] { color: var(--bone); }
.fw-slot[data-on='1']::after { opacity: 1; }
.fw-slot[data-empty='1'] { opacity: 0.45; }

/* ---- damage: direction arcs, the hit tint, the low-health pulse ---- */
.fw-arcs { position: absolute; left: 50%; top: 50%; width: 60vh; height: 60vh; margin: -30vh 0 0 -30vh; }
.fw-arc { position: absolute; inset: 0; box-sizing: border-box; border-radius: 50%; border: 0.6em solid transparent;
    border-top-color: var(--hurt); clip-path: polygon(50% 50%, 22% 0, 78% 0); opacity: 0;
    will-change: opacity, transform; }
.fw-vignette, .fw-hurt { position: absolute; inset: 0; opacity: 0; will-change: opacity; }
.fw-vignette { background: radial-gradient(ellipse at center, transparent 42%, rgb(255 59 31 / 20%) 72%,
    rgb(190 20 0 / 62%) 100%); }
.fw-hurt { background: radial-gradient(ellipse at center, transparent 55%, rgb(255 59 31 / 50%) 100%); }
.fw-dead { position: absolute; left: 0; right: 0; top: 38%; text-align: center; font-size: 1.5em;
    letter-spacing: 0.5em; color: var(--hurt); }
.fw-dead small { display: block; margin-top: 0.8em; font-size: 0.5em; color: var(--dim); letter-spacing: 0.3em; }

/* ---- F3 ---- */
.fw-perf { position: absolute; left: 1em; top: 0.8em; font: 600 0.82em/1.35 var(--font-mono, ui-monospace, monospace);
    letter-spacing: 0.02em; white-space: pre; color: var(--bone); }

/* ---- menus ---- */
.fw-menu { position: absolute; inset: 0; display: flex; align-items: center; gap: 4em; padding: 0 5vw 0 7vw;
    box-sizing: border-box; pointer-events: none;
    background: linear-gradient(90deg, rgb(16 19 26 / 93%) 0%, rgb(16 19 26 / 74%) 36%, rgb(16 19 26 / 22%) 100%); }
/* The column gives way before the panel does: on a narrow window the title's tail runs under an open panel. */
.fw-menu-col { flex: 0 1 auto; min-width: 22em; }
.fw-kicker { font-size: 0.86em; letter-spacing: 0.42em; color: var(--accent); margin-bottom: 1.1em; }
.fw-kicker::before { content: ''; display: inline-block; width: 3.2em; height: 2px; margin-right: 1.1em;
    vertical-align: middle; background: var(--accent); }
.fw-title { display: flex; align-items: baseline; margin: 0; font-size: 8.6em; font-weight: 700; line-height: 0.86;
    letter-spacing: 0.01em; white-space: nowrap; text-shadow: none; }
.fw-title b { font-weight: 700; }
.fw-title i { position: relative; display: inline-block; margin-left: 0.05em; font-style: normal; color: transparent;
    transform: skewX(-12deg); -webkit-text-stroke: 0.016em var(--bone); }
.fw-title i::after { content: ''; position: absolute; left: 100%; top: 20%; width: 1.5em; height: 58%;
    margin-left: 0.1em; transform-origin: 0 50%;
    background: repeating-linear-gradient(180deg, var(--accent) 0 0.018em, transparent 0.018em 0.145em);
    -webkit-mask-image: linear-gradient(90deg, #000, transparent);
    mask-image: linear-gradient(90deg, #000, transparent);
    animation: fw-gust 2.6s ease-in-out infinite; }
.fw-tagline { margin: 1.3em 0 0; font-size: 0.86em; letter-spacing: 0.3em; color: var(--dim); }
.fw-paused { margin: 0; font-size: 3.6em; font-weight: 700; letter-spacing: 0.12em; line-height: 1; text-shadow: none; }
.fw-nav { display: flex; flex-direction: column; align-items: flex-start; margin-top: 2.6em; }
.fw-btn { all: unset; box-sizing: border-box; position: relative; display: block; cursor: pointer; font: inherit;
    font-size: 1.45em; letter-spacing: 0.16em; padding: 0.3em 0.6em 0.3em 1.1em; color: rgb(242 235 221 / 70%);
    text-shadow: var(--outline); transition: color 0.08s, padding-left 0.12s; }
.fw-btn::before { content: ''; position: absolute; left: 0; top: 50%; width: 0.5em; height: 2px; margin-top: -1px;
    background: currentColor; opacity: 0.5; transition: width 0.12s, opacity 0.12s, background-color 0.12s; }
/* :focus, not :focus-visible: the menu always shows its selection, and the mouse moves it (menu.ts). */
.fw-btn:focus, .fw-btn[aria-expanded='true'] { color: var(--bone); padding-left: 1.7em; }
.fw-btn:focus::before, .fw-btn[aria-expanded='true']::before { width: 1.2em; background: var(--accent);
    opacity: 1; }
.fw-btn-primary { font-size: 2.1em; color: var(--bone); }
.fw-foot { margin-top: 2.6em; font-size: 0.8em; letter-spacing: 0.26em; color: var(--dim); }
.fw-foot b { font-weight: 600; color: var(--bone); animation: fw-breathe 1.6s ease-in-out infinite; }
.fw-legend { margin-top: 0.9em; letter-spacing: 0.12em; color: rgb(242 235 221 / 80%); }
.fw-build { position: absolute; right: 2.4em; bottom: 1.8em; font-size: 0.72em; letter-spacing: 0.26em;
    color: var(--dim); text-shadow: none; }

.fw-panel { position: relative; z-index: 1; pointer-events: auto; box-sizing: border-box; flex: 0 0 36em;
    max-width: calc(100% - 26em); max-height: calc(100% - 5em);
    overflow: auto; padding: 1.5em 2em 1.7em; background: rgb(16 19 26 / 94%); border-left: 2px solid var(--accent);
    text-shadow: none; scrollbar-width: thin; scrollbar-color: var(--dim) transparent; }
.fw-panel h2 { margin: 0 0 0.9em; font-size: 1.5em; font-weight: 700; letter-spacing: 0.22em; }
.fw-panel h3 { margin: 1.25em 0 0.35em; font-size: 0.74em; font-weight: 600; letter-spacing: 0.34em;
    color: var(--accent); }
.fw-row { display: grid; grid-template-columns: 10.5em 1fr 4.6em; align-items: center; gap: 1em; min-height: 2em; }
.fw-row-name { color: rgb(242 235 221 / 82%); }
.fw-row-val { text-align: right; white-space: nowrap; }
.fw-row-note { grid-column: 2 / 4; margin: -0.2em 0 0.3em; font-size: 0.78em; letter-spacing: 0.1em;
    color: var(--dim); text-transform: none; }
.fw-range { -webkit-appearance: none; appearance: none; width: 100%; height: 1.6em; margin: 0; padding: 0;
    background: transparent; cursor: pointer; --p: 50%; outline: none; }
.fw-range::-webkit-slider-runnable-track { height: 2px;
    background: linear-gradient(90deg, var(--bone) var(--p), rgb(242 235 221 / 25%) var(--p)); }
.fw-range::-moz-range-track { height: 2px;
    background: linear-gradient(90deg, var(--bone) var(--p), rgb(242 235 221 / 25%) var(--p)); }
.fw-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 0.42em; height: 1.1em;
    margin-top: calc(1px - 0.55em); border: 0; border-radius: 0; background: var(--bone); }
.fw-range::-moz-range-thumb { width: 0.42em; height: 1.1em; border: 0; border-radius: 0; background: var(--bone); }
.fw-range:hover::-webkit-slider-thumb, .fw-range:focus-visible::-webkit-slider-thumb { background: var(--accent); }
.fw-range:hover::-moz-range-thumb, .fw-range:focus-visible::-moz-range-thumb { background: var(--accent); }
.fw-range:focus-visible::-webkit-slider-runnable-track { box-shadow: 0 0.55em 0 -0.5em var(--accent); }
.fw-segs { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 0.2em 1.2em; justify-content: flex-end; }
.fw-seg { all: unset; cursor: pointer; font: inherit; padding: 0.25em 0; color: var(--dim);
    border-bottom: 2px solid transparent; }
.fw-seg:hover, .fw-seg:focus-visible { color: var(--bone); border-bottom-color: rgb(242 235 221 / 40%); }
.fw-seg[aria-pressed='true'] { color: var(--bone); border-bottom-color: var(--accent); }
.fw-panel-foot { display: flex; justify-content: space-between; margin-top: 1.5em; }
.fw-link { all: unset; cursor: pointer; font: inherit; font-size: 0.86em; letter-spacing: 0.2em; color: var(--dim);
    border-bottom: 1px solid transparent; }
.fw-link:hover, .fw-link:focus-visible { color: var(--bone); border-bottom-color: var(--accent); }
.fw-keys { display: grid; grid-template-columns: 9em 1fr 1fr; gap: 0.42em 1.2em; margin: 0; }
.fw-keys dt { color: rgb(242 235 221 / 82%); }
.fw-keys dd { margin: 0; color: var(--bone); }
.fw-keys .fw-keys-head { font-size: 0.74em; letter-spacing: 0.3em; color: var(--accent); }
.fw-tips { margin: 0; padding: 0; list-style: none; font-size: 0.9em; letter-spacing: 0.06em; text-transform: none;
    color: rgb(242 235 221 / 82%); }
.fw-tips li { margin: 0.35em 0; padding-left: 1.2em; position: relative; }
.fw-tips li::before { content: ''; position: absolute; left: 0; top: 0.6em; width: 0.6em; height: 2px;
    background: var(--accent); }
.fw-tips b { font-weight: 700; color: var(--bone); text-transform: uppercase; letter-spacing: 0.1em; }

@keyframes fw-gust { 0%, 100% { transform: scaleX(0.72); opacity: 0.75; } 50% { transform: scaleX(1); opacity: 1; } }
@keyframes fw-breathe { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@keyframes fw-dry { 0% { color: var(--hurt); } 100% { color: var(--dim); } }
@media (prefers-reduced-motion: reduce) {
    .fw-title i::after, .fw-foot b { animation: none; }
}
`

export function injectHudStyle(): void {
    if (document.getElementById(STYLE_ID) !== null) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)
}

export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    if (className !== '') e.className = className
    if (text !== undefined) e.textContent = text
    return e
}
