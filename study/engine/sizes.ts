import assert from 'node:assert/strict'

import { browser, bundle, serve } from './bundle.ts'
import { contrast } from './contrast.ts'
import { addTeardown } from './lifecycle.ts'

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- optional shutdown test in the browser.
    var retire: (() => void) | undefined
}

const box = `
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(55, 1, 0.1, 50)
camera.position.z = 4
scene.add(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:0xffaa22})))
renderer.render(scene, camera)`
const three = `import * as T from 'three-latest'
const renderer = new T.WebGLRenderer({canvas: document.querySelector('canvas')})
${box}`

const ecs = `import {createWorld, trait} from 'koota'
const Position=trait({x:0})
const store=createWorld()
store.spawn(Position({x:3}))
if(store.query(Position).length!==1) throw Error('query')`
const tests = {
    gl: three,
    gpu: `import * as T from 'three-latest/webgpu'
const renderer = new T.WebGPURenderer({canvas: document.querySelector('canvas'),forceWebGL:true})
await renderer.init()
${box}`,
    koota: `${three}
${ecs}`,
    rapier: `${three}
import RAPIER from '@dimforge/rapier3d-compat'
await RAPIER.init()
const world=new RAPIER.World({x:0,y:-9.8,z:0})
world.createRigidBody(RAPIER.RigidBodyDesc.dynamic())
world.step()
world.free()`,
    stack: `${three}
${ecs}
import RAPIER from '@dimforge/rapier3d-compat'
await RAPIER.init()
const world=new RAPIER.World({x:0,y:-9.8,z:0})
world.createRigidBody(RAPIER.RigidBodyDesc.dynamic())
world.step()
world.free()`,
    pc: `import { Application, Entity } from 'playcanvas'
const app = new Application(document.querySelector('canvas'))
const camera = new Entity('camera')
camera.addComponent('camera')
camera.setPosition(0,0,4)
app.root.addChild(camera)
const cube=new Entity('box')
cube.addComponent('render',{type:'box'})
app.root.addChild(cube)
app.start()`,
    babylon: `import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
const engine = new Engine(document.querySelector('canvas'),false)
const scene=new Scene(engine)
new FreeCamera('camera',new Vector3(0,0,-4),scene)
const cube=CreateBox('box',{},scene)
cube.material=new StandardMaterial('amber',scene)
cube.material.emissiveColor.set(1,0.5,0)
engine.runRenderLoop(()=>scene.render())`,
    fiber: `import { createElement as h } from 'react'
import {createRoot} from 'react-dom/client'
import {Canvas} from '@react-three/fiber'
createRoot(document.body).render(h(Canvas,{},h('mesh',{},h('boxGeometry'),h('meshBasicMaterial',{color:0xffaa22}))))`,
    galacean: `import { WebGLEngine, Camera, MeshRenderer, PrimitiveMesh, UnlitMaterial } from '@galacean/engine'
const engine=await WebGLEngine.create({canvas:document.querySelector('canvas')})
const root=engine.sceneManager.activeScene.createRootEntity()
const camera=root.createChild('camera')
camera.addComponent(Camera)
camera.transform.setPosition(0,0,4)
const cube=root.createChild('box').addComponent(MeshRenderer)
cube.mesh=PrimitiveMesh.createCuboid(engine,1,1,1)
cube.setMaterial(new UnlitMaterial(engine))
engine.run()`,
}

const lifecycle = process.argv.includes('--lifecycle')
const client = await browser()
async function sample(id: string, test: string) {
    const { bytes, files } = await bundle(
        id,
        `${lifecycle ? addTeardown(id, test) : test}\ndocument.title="ready"`,
        '<canvas width="256" height="256"></canvas>',
    )
    const page = await client.newPage({ viewport: { width: 256, height: 256 } })
    const errors: string[] = []
    page.on('console', (m) => {
        if (m.type() === 'error') {
            errors.push(m.text())
        }
        if (m.type() === 'warning') {
            process.stdout.write(`${id} ${m.text()}\n`)
        }
    })
    page.on('pageerror', (e) => errors.push(e.message))
    const site = await serve(files)
    try {
        await page.goto(site.url)
        await page.waitForFunction(() => document.title === 'ready')
        const path = `dist/${id}.png`
        await page.waitForTimeout(700)
        const png = await page.screenshot({ path })
        const range = await contrast(page, png)
        if (lifecycle) {
            await page.evaluate(() => {
                if (!globalThis.retire) {
                    throw new Error('No shutdown')
                }
                globalThis.retire()
            })
            process.stdout.write(`${id} shutdown returned\n`)
        } else {
            process.stdout.write(`${id} ${bytes} gzip bytes, contrast ${range}\n`)
        }
        assert.deepEqual(errors, [])
        assert.ok(range > 18, id)
    } finally {
        await page.close()
        site.close()
    }
}
try {
    for (const [id, test] of Object.entries(tests)) {
        // oxlint-disable-next-line no-await-in-loop -- independent renderer startups, one software GPU.
        await sample(id, test)
    }
} finally {
    await client.close()
}
