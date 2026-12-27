// The end card: the overlay every ad ends on, "Level complete" or "Try again", with the score
// counting up, the stars landing one by one and the big green button. Games reach it through
// `ctx.end`; the shell takes it away on restart and on leaving.

import { esc, html, must } from './dom.ts'
import type { EndCard, EndResult } from './types.ts'

const STAR =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l6.2 12.6 13.8 2-10 9.8 2.4 13.8L24 35.6 11.6 42.2 14 28.4 4 18.6l13.8-2z"/></svg>'

const fmt = (n: number): string => Math.round(n).toLocaleString('en-US')

export interface ShellEndCard extends EndCard {
  el: HTMLElement
  /** The game is paused (help is open, the tab is hidden): a card still on its way waits. */
  hold(on: boolean): void
}

export function makeEndCard(): ShellEndCard {
  const el = html(`<div class="endcard" hidden></div>`)
  let timer = 0
  let raf = 0
  let token = 0
  let held = false
  // The card on its way, and how much of its delay is left.
  let coming: { result: EndResult; left: number; since: number } | null = null

  function wait(): void {
    if (!coming || held) return
    coming.since = performance.now()
    timer = window.setTimeout(() => {
      const r = coming!.result
      coming = null
      reveal(r, token)
    }, coming.left)
  }

  function clear(): void {
    token++
    window.clearTimeout(timer)
    cancelAnimationFrame(raf)
    timer = 0
    raf = 0
    coming = null
  }

  function reveal(r: EndResult, mine: number): void {
    const stars =
      r.stars === undefined
        ? ''
        : `<p class="end-stars" role="img" aria-label="${r.stars} of 3 stars">${[1, 2, 3]
            .map((i) => `<span class="end-star" data-on="${i <= r.stars!}" style="--i:${i}">${STAR}</span>`)
            .join('')}</p>`
    el.innerHTML = `
      <div class="end-card" role="dialog" aria-live="polite" data-won="${r.won}">
        <p class="caption end-title">${esc(r.title)}</p>
        ${stars}
        ${r.score === undefined ? '' : `<p class="end-score" data-score>0</p>`}
        ${r.best ? `<p class="end-best">${esc(r.best)}</p>` : ''}
        ${r.note ? `<p class="end-note">${esc(r.note)}</p>` : ''}
        <button class="btn end-btn" data-go>${esc(r.action)}</button>
      </div>`
    el.hidden = false
    el.dataset.won = String(r.won)
    const go = must<HTMLButtonElement>(el, '[data-go]')
    go.addEventListener(
      'click',
      () => {
        if (mine !== token) return
        api.hide()
        r.onAction()
      },
      { once: true },
    )
    // A key still held from the game must not press the button as it appears.
    go.addEventListener('keydown', (e) => e.repeat && e.preventDefault())
    go.focus({ preventScroll: true })

    if (r.score !== undefined) {
      const out = must(el, '[data-score]')
      const total = r.score
      const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      const t0 = performance.now()
      const dur = calm ? 0 : Math.min(900, 300 + Math.abs(total) * 4)
      const tick = (now: number) => {
        if (mine !== token) return
        // A frame's time can be a little before t0: never count down from zero.
        const k = dur === 0 ? 1 : Math.max(0, Math.min(1, (now - t0) / dur))
        out.textContent = fmt(total * (1 - (1 - k) ** 3))
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
      out.textContent = dur === 0 ? fmt(total) : '0'
    }
  }

  const api: ShellEndCard = {
    el,
    show(r) {
      clear()
      el.hidden = true
      coming = { result: r, left: Math.max(0, r.delay ?? 700), since: 0 }
      wait()
    },
    hide() {
      clear()
      el.hidden = true
      el.replaceChildren()
      delete el.dataset.won
    },
    hold(on) {
      if (on === held) return
      held = on
      // Back from the help sheet with the card already up: the keyboard returns to its button.
      if (!on && !el.hidden) el.querySelector<HTMLElement>('[data-go]')?.focus({ preventScroll: true })
      if (!coming) return
      if (on) {
        window.clearTimeout(timer)
        coming.left = Math.max(0, coming.left - (performance.now() - coming.since))
      } else wait()
    },
  }
  return api
}
