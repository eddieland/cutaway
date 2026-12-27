// The launcher: a line on what this is, then one card per game, styled like the ad it answers.

import { addDoor } from '../changelog/door.ts'
import { GAMES } from '../games/registry.ts'
import { href } from '../router.ts'
import { esc, gameColors, html } from '../shell/dom.ts'
import { savedProgress } from '../shell/saved.ts'
import type { GameInfo } from '../shell/types.ts'

/** Made by the art kit: `pnpm capture kit poster`. */
const POSTER = new URL('./poster.webp', import.meta.url).href
const REPO = 'https://github.com/eddieland/realgameplay'

/** What you have done in a game, for its card: nothing until you have played it. */
export function record(saved: { level: number; best: number }): string {
  const parts: string[] = []
  if (saved.best > 0) parts.push(`Best ${saved.best.toLocaleString('en-US')}`)
  if (saved.level > 1) parts.push(`Level ${saved.level}`)
  return parts.join(' · ')
}

function card(g: GameInfo): string {
  const ready = Boolean(g.load)
  const mine = ready ? record(savedProgress(g.slug)) : ''
  return `
    <li>
      <a class="card" href="${href(g.slug)}" style="${gameColors(g.colors)}" data-ready="${ready}">
        <div class="card-top">
          ${g.art}
          <p class="caption">${esc(g.caption)}</p>
          <span class="chip">${ready ? 'Playable' : 'Soon'}</span>
        </div>
        <div class="card-meta">
          <h2>${esc(g.title)}</h2>
          <p>${esc(g.pitch)}</p>
          ${mine ? `<p class="card-best">${esc(mine)}</p>` : ''}
          <span class="play-btn">${ready ? 'Play' : 'Peek'}</span>
        </div>
      </a>
    </li>`
}

export function openHome(root: HTMLElement): () => void {
  const playable = GAMES.filter((g) => g.load).length
  const count = `${GAMES.length} games · ${playable} playable${playable < GAMES.length ? ' so far' : ''}`

  document.title = 'realgameplay'
  document.body.dataset.page = 'home'
  root.replaceChildren(
    html(`
      <div class="home">
        <header class="topbar">
          <a class="brand" href="/" aria-label="realgameplay, home">
            <img src="/favicon.svg" width="28" height="28" alt="" />
            <span>realgameplay</span>
          </a>
          <a class="source" href="${REPO}" rel="noopener">Source</a>
        </header>
        <section class="hero">
          <h1>You saw the ad.<br /><mark>Save the guy in it.</mark></h1>
          <div class="poster">
            <img src="${POSTER}" width="800" height="840" alt="A phone showing a mobile game ad that says YOU LOSE. In it Milo screams “not the hand!” as a giant white cursor hand reaches in and jabs him in the cheek. Behind him a huge red Duke makes off with his crying dog." />
          </div>
          <div class="hero-words">
            <p>This is Milo. He’s stuck inside bad mobile game ads, where a giant cursor hand plays him, badly. It has never won. Open a game, touch the screen, and you play him instead.</p>
            <p class="count">${count}</p>
          </div>
        </section>
        <ul class="grid">${GAMES.map(card).join('')}</ul>
        <footer class="foot">
          <p>Original games in the style of mobile game ads. Not affiliated with any game, publisher or ad network.</p>
        </footer>
      </div>`),
  )
  addDoor(root.firstElementChild as HTMLElement)
  return () => {
    delete document.body.dataset.page
  }
}

export function openMissing(root: HTMLElement): () => void {
  document.title = 'Not found · realgameplay'
  document.body.dataset.page = 'missing'
  root.replaceChildren(
    html(`
      <div class="missing">
        <p class="caption">LEVEL NOT FOUND</p>
        <p>There’s no game at this address.</p>
        <a class="btn" href="/">All games</a>
      </div>`),
  )
  return () => {
    delete document.body.dataset.page
  }
}
