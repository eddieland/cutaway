// Second prediction on the same page. Exercise API names outside the launch snippets.
// Game-specific GPU resources still need separate cleanup. This tests a call, not reclamation.
const teardown: Record<string, string> = {
    gl: 'renderer.dispose()',
    gpu: 'renderer.dispose()',
    koota: 'store.query(Position)[0].destroy(); store.destroy(); renderer.dispose()',
    rapier: 'world.removeRigidBody(body); world.free(); renderer.dispose()',
    stack:
        'store.query(Position)[0].destroy(); store.destroy(); ' +
        'world.removeRigidBody(body); world.free(); renderer.dispose()',
    pc: 'cube.destroy(); app.destroy()',
    babylon: 'engine.stopRenderLoop(); cube.dispose(); scene.dispose(); engine.dispose()',
    fiber: 'root.unmount()',
    galacean: 'engine.pause(); cube.entity.destroy(); engine.destroy()',
}

export function addTeardown(id: string, src: string) {
    const code = teardown[id]
    if (!code) {
        throw new Error(id)
    }
    const boot = src
        .replace('world.createRigidBody(', 'const body=world.createRigidBody(')
        .replace('world.free()', '')
        .replace('createRoot(document.body).render(', 'const root=createRoot(document.body);root.render(')
    return `${boot}\nwindow.retire=()=>{${code}}`
}
