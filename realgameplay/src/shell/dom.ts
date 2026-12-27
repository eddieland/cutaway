/** Escape text for an HTML template. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/** Build an element from one root's worth of HTML. */
export function html<T extends HTMLElement = HTMLElement>(markup: string): T {
  const t = document.createElement('template')
  t.innerHTML = markup.trim()
  return t.content.firstElementChild as T
}

export function must<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector)
  if (!el) throw new Error(`missing ${selector}`)
  return el
}

/** The colours of a game as CSS custom properties, for its card and its page. */
export function gameColors(colors: { sky: string; ground: string; accent: string }): string {
  return `--sky:${colors.sky};--ground:${colors.ground};--accent:${colors.accent}`
}
