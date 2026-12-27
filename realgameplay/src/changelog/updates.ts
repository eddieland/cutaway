// WE ACTUALLY UPDATED IT: what changed, as the card an ad would end on, only true. Loaded when the
// launcher's starburst is pressed (door.ts); its words are `/changelog.json`, made by plugin.ts.

import './updates.css'

import { esc, html, must } from '../shell/dom.ts'
import type { Change } from './plugin.ts'

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const oldDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** The list, by the visitor's own day. `seen` is when the newest change they have read was made. */
function list(changes: Change[], seen: string): string {
  const days = new Map<string, Change[]>()
  for (const c of changes) {
    const date = new Date(c.at)
    const key = (date.getFullYear() === new Date().getFullYear() ? day : oldDay).format(date)
    days.set(key, [...(days.get(key) ?? []), c])
  }
  const item = (c: Change) => `<li>${c.at > seen ? '<b class="updates-new">New</b> ' : ''}${esc(c.text)}</li>`
  return [...days].map(([d, cs]) => `<h3>${esc(d)}</h3><ul>${cs.map(item).join('')}</ul>`).join('')
}

/** Open the card over the launcher. It leaves the page when it is closed. `read` is told when the newest change
 *  was made, once the words are there to read. */
export function openUpdates(home: HTMLElement, seen: string, read: (newest: string) => void): void {
  if (home.querySelector('.updates')) return
  const card = html<HTMLDialogElement>(`
    <dialog class="updates" aria-labelledby="updates-title">
      <div class="updates-card">
        <h2 id="updates-title" class="caption">We actually updated it</h2>
        <div class="updates-list" tabindex="0" role="region" aria-label="Changes"><p role="status">Loading, for real…</p></div>
        <button class="btn" type="button" data-close>Wow. OK</button>
      </div>
    </dialog>`)
  const box = must(card, '.updates-list')
  const load = async () => {
    try {
      const changes = (await (await fetch('/changelog.json')).json()) as Change[]
      box.innerHTML = list(changes, seen)
      // Closed again before they came: not read.
      if (changes[0] && card.open) read(changes[0].at)
    } catch {
      box.innerHTML = '<p role="status">It didn’t load. The ads never mention that part. <button type="button" data-again>Try again</button></p>'
    }
  }
  card.addEventListener('click', (e) => {
    const on = e.target as Element
    // A tap beside the card lands on the dialog itself, and so does the second tap of a double one that opened it.
    if (on === card ? performance.now() - opened > 400 : on.closest('[data-close]')) card.close()
    else if (on.closest('[data-again]')) {
      box.focus()
      void load()
    }
  })
  card.addEventListener('close', () => card.remove())
  home.append(card)
  card.showModal()
  const opened = performance.now()
  void load()
}
