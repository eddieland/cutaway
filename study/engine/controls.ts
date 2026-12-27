import assert from 'node:assert/strict'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'

// Change only the disposable copy of A. First match the sample count, then omit the three particle draws too.
// Retain CPU spray updates so these are rendering controls, not a second optimization of the simulation.
async function edit(file: string, before: string, after: string) {
    const src = await readFile(file, 'utf8')
    assert.ok(src.includes(before), before)
    await writeFile(file, src.replace(before, after))
}
export async function controlEntry(id: string) {
    const root = `dist/controls/${id}`
    await mkdir(root, { recursive: true })
    await Promise.all(['a', 'breaker', 'probe.ts'].map((name) => cp(name, `${root}/${name}`, { recursive: true })))
    await edit(`${root}/breaker/app/gfx.ts`, 'antialias: true', 'antialias: false')
    if (id === 'f') {
        const file = `${root}/breaker/app/scene.ts`
        await edit(file, 'scene.add(spray)', 'spray.visible = false')
        await edit(file, 'scene.add(mesh)', 'mesh.visible = false')
    }
    return `import '../controls/${id}/a/main.ts'`
}
