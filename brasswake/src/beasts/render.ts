import { well } from './well.ts'
import { trough } from './trough.ts'
import { pose } from '../actors.ts'
import { bowGrip, rodGrip } from '../combat/grip.ts'
import type { Contacts } from '../contact.ts'
import { clamp } from '../mesh.ts'
import type { Rig } from '../motion.ts'
import type { renderer, View } from '../renderer.ts'
import type { World } from '../world.ts'
import { gateCamera, roadCamera } from './camera.ts'
import { ape, cart, fisher, gull, outline, toll } from './carving.ts'
import type { Road } from './field.ts'
import { articulate, coats, flight, landPlayer, skins } from './pose.ts'
import { beam, pans, rack, table } from './landings.ts'
import { wheelRoad } from './ruts.ts'
import { bird, gate, shrine, sow } from './road.ts'

export function models(gpu: ReturnType<typeof renderer>, v: View, world: World, road: Road) {
    const wheel = gpu.upload(skins.well.mesh, 1)
    const channel = trough(gpu, road)
    const pig = gpu.upload(skins.rutsow.mesh, 1)
    const east = wheelRoad(gpu, road)
    const close = gpu.upload(skins.ape.mesh, 1)
    const middle = gpu.upload(ape(false), 1)
    const far = gpu.upload(outline(), 1)
    const wing = gpu.upload(skins[2].mesh, 1)
    const frame = gpu.upload(skins[3].mesh, 1)
    const wingsFar = gpu.upload(fisher(), 1)
    const frameFar = gpu.upload(toll(), 1)
    const places = [
        { site: bird, base: gpu.upload(pans(), 1), hinge: gpu.upload(rack(), 1), x: -3.46, z: 2.15 },
        { site: shrine, base: gpu.upload(table(), 1), hinge: gpu.upload(beam(), 1), x: 3.64, z: -0.48 },
    ]
    const wagon = gpu.upload(cart(), 1)
    const flock = gpu.upload(gull(), 6)
    const bow = gpu.upload(bowGrip.mesh, 3)
    const rod = gpu.upload(rodGrip.mesh, 1)
    const pure = gpu.upload(coats.Pure.mesh, 1)
    const mail = gpu.upload(coats.Half.mesh, 1)
    const { hero } = road.state
    function camera() {
        const a = road.focus
        v.f = Math.min(v.width * 1.52, v.height * 0.89)
        if (a?.site === gate) gateCamera(v, road)
        else roadCamera(v, road)
    }
    function animate(r: Rig, t: number) {
        landPlayer(r, road, world.land)
        for (const a of road.actors) {
            const o = a.body
            a.row = 0
            if (a.site === sow && road.west.data.east === 'mended' && !a.active) continue
            if (Math.hypot(o.x - v.x, o.z - v.z) > (a.site === gate ? 55 : 48)) {
                continue
            }
            articulate(r, a, t, world.land)
        }
        flock.size = 0
        const w = road.wagon
        const age = road.fight?.cart === false ? road.burst : 0
        if (age > 3.5 || Math.hypot(w.x - v.x, w.z - v.z) > 14) {
            return
        }
        for (let i = 0; i < 6; i++) {
            const u = Math.max(0, age - i * 0.024)
            const heading = (i % 2 ? -1 : 1) * (0.58 + 0.4 * i)
            const d = u * (2 + 0.22 * i)
            const x = w.x + (i % 2 ? -0.39 : 0.39) + d * Math.sin(heading)
            const y = w.y + 1.21 + u * (3.5 + i * 0.46) - 0.34 * u * u + 0.06 * Math.sin(10 * u + i)
            const z = w.z + (0.52 - Math.floor(i / 2) * 0.52) + d * Math.cos(heading)
            const row = flight(r, t + i * 0.26, clamp(u * 6))
            pose(flock, x, y, z, heading, 0, 0, 0, 0, row, 0, 0, 3)
        }
    }
    function contacts(field: Contacts) {
        for (const a of road.actors) {
            const o = a.body
            if (a.site === sow && !a.row) continue
            field.stamp(o.x, o.z, 0.64, 0.52, 1.34, 116)
            if (a.site === gate) {
                for (let s = -1; s <= 1; s += 2) {
                    field.stamp(o.x + s * 0.8, o.z - 0.41, 0.25, 0.31, 0.7, 159)
                    const j = s < 0 ? 0 : 3
                    if ((a.wrists[j + 1] ?? 1) < 0.68 && a.fellAt === undefined) {
                        field.stamp(o.x + (a.wrists[j] ?? 0), o.z + (a.wrists[j + 2] ?? 0), 0.23, 0.24, 0.63, 147)
                    }
                }
            }
        }
    }
    function draw(depth: boolean) {
        channel.town()
        if ((!road.audience || road.audience.site === well) && gpu.visible(well.x, 3, well.z + 5, 12)) channel.draw(depth)
        if (road.audience?.site !== well && Math.abs(hero.x - sow.x) < 32 && gpu.visible(sow.x, 2, sow.z, 13)) east()
        for (const a of road.actors) {
            const { body: o, site } = a
            // From further up the lane an earlier opponent can stand between the
            // visitor and the lens. Leave the actor in the shadow pass.
            if (!depth && road.audience && a !== road.audience && (road.audience.site !== gate || site !== bird))
                continue
            if (!a.row || !gpu.visible(o.x, o.y + site.height / 2, o.z, site === well ? 12 : 5.6)) {
                continue
            }
            const d = Math.hypot(o.x - v.x, o.z - v.z)
            if ((depth && d > 31) || (site !== gate && d > 48)) {
                continue
            }
            const px = (o.h * v.f) / d
            const mesh =
                site === well ? wheel : site === sow
                    ? pig
                    : site === bird
                      ? depth || px < 156
                          ? wingsFar
                          : wing
                      : site === gate
                        ? px < 61
                            ? far
                            : depth || (px < 179 && !a.active && road.focus !== a)
                              ? middle
                              : close
                        : depth || px < 156
                          ? frameFar
                          : frame
            pose(mesh, o.x, o.y, o.z, a.heading, 0, 0, 0, 0, a.row, 0, 0, 3)
            gpu.draw(mesh, 1)
        }
        for (const { site, base, hinge, x, z } of places) {
            if (road.audience && road.audience.site !== site && !(road.audience.site === gate && site === bird))
                continue
            const y = world.land.height(site.x, site.z)
            if (Math.abs(hero.z - site.z) > 28 || !gpu.visible(site.x, y + 3, site.z, 8)) continue
            base.size = 1
            base.data[0] = site.x
            base.data[1] = y
            base.data[2] = site.z
            base.data[4] = base.data[6] = 1
            gpu.draw(base, 2)
            const u = road.propFall(site)
            hinge.size = 1
            hinge.data[0] = site.x + x
            hinge.data[1] = y + 0.28
            hinge.data[2] = site.z + z
            hinge.data[3] = site === bird ? 0.76 : 0.13
            hinge.data[4] = hinge.data[6] = 1
            hinge.data[5] = (site === bird ? 1 : -1) * (u * u * 1.5 + 0.06)
            gpu.draw(hinge, 2)
        }
        const w = road.wagon
        if (gpu.visible(w.x, w.y, w.z, 2) && Math.abs(hero.z - w.z) < 17) {
            const u = road.propFall(gate)
            wagon.size = 1
            wagon.data[0] = w.x - 0.87 * u
            wagon.data[1] = w.y + Math.sin(Math.PI * u) * 0.63 + 0.57 * u
            wagon.data[2] = w.z
            wagon.data[3] = -0.19 - u * 0.75
            wagon.data[4] = 1
            wagon.data[5] = -1.64 * u
            wagon.data[6] = 1
            gpu.draw(wagon, 2)
        }
        if (!depth) {
            gpu.draw(flock, 1)
        }
    }
    function props(i: number, hands: typeof bow) {
        return (i === 31 || i === 32) && road.state.people[i]?.tool === 6 ? bow : hands
    }
    function player(batch: typeof pure, hands: typeof pure) {
        const g = road.fight ?? road.west.fight
        const tool = g && g.left.weapon !== 'Blade' ? (g.left.weapon === 'Bow' ? bow : rod) : hands
        if (road.state.tool) {
            tool.data.set(batch.data, tool.size++ * 12)
        }
        if (g) {
            const playerCoat = g.left.build === 'Pure' ? pure : mail
            playerCoat.data.set(batch.data)
            playerCoat.size = 1
            playerCoat.data[4] = g.left.home === 'Blade' ? 0xd84221 : g.left.home === 'Bow' ? 0x16826a : 0x7642c0
            playerCoat.data[11] = (batch.data[11] ?? 0) - (playerCoat === pure ? 3 : 1)
            batch.size = 0
            gpu.draw(playerCoat, 1)
            if (tool === rod) {
                gpu.draw(tool, 1)
            }
        } else {
            gpu.draw(batch, 1)
        }
        gpu.draw(bow, 1)
        gpu.draw(hands, 1)
    }
    return { animate, draw, player, camera, contacts, props }
}
