/** Tiny DOM helpers. This is the whole "framework" (decision D6). */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag)
    if (className !== '') {
        node.className = className
    }
    if (text !== '') {
        node.textContent = text
    }
    return node
}

/** Thousands separators without Intl's per-call allocations mattering: only called on change. */
export function formatCount(value: number): string {
    return Math.round(value).toLocaleString('en-US')
}

/** Set text only when it differs, so an unchanged HUD costs nothing. */
export function setText(node: HTMLElement, text: string): void {
    if (node.textContent !== text) {
        node.textContent = text
    }
}
