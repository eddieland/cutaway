import { PALETTE, cssHex } from '@cutaway/core'
import type { CapabilityTier } from '@cutaway/core'

import { el, formatCount, setText } from './dom.ts'

export interface GalleryCard {
    readonly id: string
    /** "E02" */
    readonly number: string
    readonly title: string
    readonly teaches: string
    readonly needs: 'basic' | 'full'
    readonly live: boolean
    /** "signature exhibit", "stretch", "side quest", or "". */
    readonly note: string
    /** Optional screenshot, relative URL. */
    readonly thumb?: string
}

export interface GalleryWing {
    readonly name: string
    readonly blurb: string
    readonly cards: readonly GalleryCard[]
}

export interface GalleryOptions {
    readonly pitch: string
    readonly sub: string
    readonly wings: readonly GalleryWing[]
    /** The exhibit the hero is running, for its call to action. */
    readonly heroCard: GalleryCard | undefined
    onOpen: (id: string) => void
}

export interface Gallery {
    /** The hero's canvas goes in here. */
    readonly heroSlot: HTMLElement
    /** Called once the renderer has started and the device's tier is known. */
    setTier: (tier: CapabilityTier) => void
    /** Live numbers from the hero scene. */
    setHeroStat: (drawn: number, total: number) => void
    setVisible: (visible: boolean) => void
    dispose: () => void
}

const LEGEND: readonly { key: keyof typeof PALETTE; label: string }[] = [
    { key: 'drawn', label: 'Drawn' },
    { key: 'rejectedFrustum', label: 'Rejected by the frustum' },
    { key: 'falsePositive', label: 'Passed, but not really in view' },
    { key: 'frustum', label: 'The culling camera' },
]

/** The front door: pitch, live hero, and a card for every exhibit in the catalogue. */
export function createGallery(root: HTMLElement, options: GalleryOptions): Gallery {
    const page = el('main', 'cw-gallery')

    const hero = el('section', 'cw-hero')
    const heroSlot = el('div', 'cw-hero-canvas')
    const heroShade = el('div', 'cw-hero-shade')
    const heroText = el('div', 'cw-hero-text')
    const stat = el('p', 'cw-hero-stat')
    const statDrawn = el('strong', '', '–')
    const statTotal = el('span', '', '–')
    stat.append(
        el('span', 'cw-live-dot'),
        'Live. This town has ',
        statTotal,
        ' objects. Only the ',
        statDrawn,
        ' inside the wedge are being drawn.',
    )
    stat.hidden = true
    heroText.append(
        el('div', 'cw-eyebrow', 'Cutaway'),
        el('h1', 'cw-pitch', options.pitch),
        el('p', 'cw-sub', options.sub),
        stat,
    )
    if (options.heroCard !== undefined) {
        const card = options.heroCard
        const cta = el('a', 'cw-cta', `Open ${card.title}`)
        cta.href = `?x=${card.id}`
        cta.addEventListener('click', (event) => {
            event.preventDefault()
            options.onOpen(card.id)
        })
        heroText.append(cta)
    }
    hero.append(heroSlot, heroShade, heroText)

    const legend = el('ul', 'cw-legend')
    for (const item of LEGEND) {
        const swatch = PALETTE[item.key]
        const li = el('li')
        const mark = el('span', `cw-legend-mark is-${swatch.style}`)
        mark.style.setProperty('--c', cssHex(swatch.hex))
        li.append(mark, item.label)
        legend.append(li)
    }
    const legendWrap = el('section', 'cw-legend-wrap')
    legendWrap.append(el('p', 'cw-legend-title', 'One visual language, in every exhibit'), legend)

    const wings = el('div', 'cw-wings')
    const cardNodes: { card: GalleryCard; node: HTMLAnchorElement; badge: HTMLElement }[] = []
    for (const wing of options.wings) {
        const section = el('section', 'cw-wing')
        const head = el('div', 'cw-wing-head')
        head.append(el('h2', '', wing.name), el('p', '', wing.blurb))
        const grid = el('div', 'cw-cards')
        for (const card of wing.cards) {
            const node = el('a', `cw-card ${card.live ? 'is-live' : 'is-soon'}`)
            if (card.live) {
                node.href = `?x=${card.id}`
                node.addEventListener('click', (event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) {
                        return
                    }
                    event.preventDefault()
                    options.onOpen(card.id)
                })
            } else {
                node.setAttribute('aria-disabled', 'true')
            }
            const art = el('div', 'cw-card-art')
            if (card.thumb !== undefined) {
                const img = el('img')
                img.src = card.thumb
                img.alt = ''
                img.loading = 'lazy'
                art.append(img)
            }
            art.append(el('span', 'cw-card-number', card.number))
            const status = el('span', 'cw-card-status', card.live ? 'Live' : 'Coming soon')
            art.append(status)
            const body = el('div', 'cw-card-body')
            const titleRow = el('h3', '', card.title)
            body.append(titleRow)
            if (card.note !== '') {
                body.append(el('span', 'cw-card-note', card.note))
            }
            body.append(el('p', 'cw-card-teaches', card.teaches))
            const badge = el(
                'span',
                'cw-card-tier',
                card.needs === 'full' ? 'Needs WebGPU compute' : 'Runs almost anywhere',
            )
            body.append(badge)
            node.append(art, body)
            grid.append(node)
            cardNodes.push({ card, node, badge })
        }
        section.append(head, grid)
        wings.append(section)
    }

    const footer = el('footer', 'cw-footer')
    footer.append(
        el(
            'p',
            '',
            'Built in the open as a learning project: agents write most of the code, a human predicts, measures ' +
                'on real phones, and explains. One runtime dependency: three.js. Art: KayKit City Builder Bits ' +
                '(CC0).',
        ),
    )

    page.append(hero, legendWrap, wings, footer)
    root.append(page)

    return {
        heroSlot,
        setTier(tier) {
            page.dataset['tier'] = tier
            for (const { card, node, badge } of cardNodes) {
                const blocked = tier === 'none' || (card.needs === 'full' && tier !== 'full')
                node.classList.toggle('is-blocked', blocked)
                if (!blocked) {
                    continue
                }
                badge.textContent =
                    tier === 'none'
                        ? 'Needs WebGPU or WebGL 2: not on this device'
                        : 'Needs WebGPU compute: not on this device'
            }
            hero.classList.toggle('is-static', tier === 'none')
        },
        setHeroStat(drawn, total) {
            stat.hidden = false
            setText(statDrawn, formatCount(drawn))
            setText(statTotal, formatCount(total))
        },
        setVisible(visible) {
            page.hidden = !visible
        },
        dispose() {
            page.remove()
        },
    }
}
