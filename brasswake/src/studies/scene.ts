// Only the comparison page requests a pose. Keep each game's own camera and renderer.
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
export const poseName = query.get('menuPose')
export const afterDark = query.has('night') && (poseName !== null || !['/', '/index.html'].includes(location.pathname))
export function isolate(land: HTMLCanvasElement) {
    document.body.append(land)
    land.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:100;pointer-events:none'
    for (const node of document.body.children) {
        if (node !== land && node instanceof HTMLElement) {
            node.style.visibility = 'hidden'
        }
    }
    document.body.style.overflow = 'hidden'
    document.body.style.display = 'block'
}
