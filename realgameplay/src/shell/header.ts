// The header every game shares: back to the launcher, the title, the game's readouts (level and
// score), and restart, sound and how to play. Games reach it through `ctx.header`.

import { esc, html, must } from './dom.ts'
import { ICONS } from './icons.ts'
import type { GameHeader, GameInfo } from './types.ts'

export interface Header {
  el: HTMLElement
  api: GameHeader
  /** Show the sound switch as on or off. */
  muted(value: boolean): void
  /** Show the help sheet as open or closed. */
  helpOpen(value: boolean): void
  /** Clear the readouts (a restart). */
  reset(): void
}

export interface HeaderActions {
  restart?: () => void
  sound: () => void
  help: () => void
}

export function makeHeader(info: GameInfo, actions: HeaderActions): Header {
  const el = html(`
    <header class="gamebar">
      <a class="back" href="/" aria-label="All games" title="All games">${ICONS.back}</a>
      <h1 class="title">${esc(info.title)}</h1>
      <div class="readouts" aria-live="polite">
        ${info.load ? '' : '<span class="pill soon">Soon</span>'}
        <span class="pill level" hidden></span>
        <span class="pill score" hidden></span>
      </div>
      <div class="tools">
        ${actions.restart ? `<button class="tool" data-act="restart" aria-label="Restart" title="Restart">${ICONS.restart}</button>` : ''}
        <button class="tool" data-act="sound" aria-label="Sound" title="Sound (M)" aria-pressed="true">${ICONS.soundOn}</button>
        <button class="tool" data-act="help" aria-label="How to play" title="How to play" aria-expanded="false">${ICONS.help}</button>
      </div>
    </header>`)

  const level = must(el, '.level')
  const score = must(el, '.score')
  const soundButton = must(el, '[data-act="sound"]')
  const helpButton = must(el, '[data-act="help"]')

  el.addEventListener('click', (e) => {
    const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act
    if (act === 'restart') actions.restart?.()
    else if (act === 'sound') actions.sound()
    else if (act === 'help') actions.help()
  })

  const show = (pill: HTMLElement, text: string | null) => {
    pill.hidden = text === null
    pill.textContent = text ?? ''
  }

  const api: GameHeader = {
    level: (n) => {
      // The word is CSS (`Level`, or `Lv` on a narrow phone), so the label says it in full.
      show(level, n === null ? null : String(n))
      if (n === null) level.removeAttribute('aria-label')
      else level.setAttribute('aria-label', `Level ${n}`)
    },
    score: (value) => show(score, value === null ? null : typeof value === 'number' ? value.toLocaleString('en-US') : value),
  }

  return {
    el,
    api,
    muted(value) {
      soundButton.setAttribute('aria-pressed', String(!value))
      soundButton.innerHTML = value ? ICONS.soundOff : ICONS.soundOn
    },
    helpOpen(value) {
      helpButton.setAttribute('aria-expanded', String(value))
    },
    reset() {
      api.level(null)
      api.score(null)
    },
  }
}
