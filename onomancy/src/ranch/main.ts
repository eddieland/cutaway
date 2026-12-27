/** The ranch client. It dispatches the portal's moves and shows the portal's views (ADR 0014, ADR 0016). */
import { loadContent } from '@content/validate.ts'
import { portraits } from '@stage/look/portrait.ts'

import { Guide } from './guide.ts'
import { lead, leadLooks } from './lead.ts'
import { followLinks, visited } from './link.ts'
import { Panel, h } from './panel.ts'

import './ranch.css'
import { Place } from './place.ts'
import { followOtherTabs, isQuiet, restore } from './storage.ts'
import { Story } from './story.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#place')
if (!canvas) {
    throw new Error('index.html has no #place')
}
const content = loadContent()
const panel = new Panel()

/** The one thing the page cannot do without. */
function open(on: HTMLCanvasElement): Place {
    try {
        return new Place(on)
    } catch (error) {
        void panel.ask(() => [
            h('h2', { class: 'title' }, 'The ranch needs WebGL 2.'),
            h('p', { class: 'said' }, 'This browser does not have it, or has turned it off. Another browser may.'),
        ])
        throw error
    }
}

const place = open(canvas)
// Her face, twice for each way it goes, before she starts to move.
const rancher = place.setLead(leadLooks)
const poses = Object.entries(lead.faces)
const drawn = portraits(
    place.stage.renderer,
    rancher.creature.body,
    poses.flatMap(([, face]) => [face, { ...face, jaw: 0.3 }]),
    208,
)
for (const [i, [id]] of poses.entries()) {
    panel.faces[id] = [drawn[i * 2], drawn[i * 2 + 1]]
}
panel.onCover = (px) => {
    place.coveredPx = px
}
panel.onHurry = (on) => {
    place.rate = on ? 3 : 1
}
panel.onSkim = (on) => {
    place.skim = on
}
panel.onTap = () => {
    place.audio.unlock()
    place.audio.play('tap')
}
place.audio.muted = isQuiet()
followOtherTabs()
followLinks()
void new Story(content, place, panel, restore(content), visited(content), Guide.open()).run()
place.stage.ready()
