/** Two small helpers for the page, from eddieland/cutaway (packages/shell). */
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

/** Set text only when it differs, so an unchanged HUD costs nothing. */
export function setText(node: HTMLElement, text: string): void {
    if (node.textContent !== text) {
        node.textContent = text
    }
}
