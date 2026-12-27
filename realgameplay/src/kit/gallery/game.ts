// The example in docs/art-kit.md, as a game would have it. The only addition: he loses his good gun.

import type { MountGame } from '../../shell/types.ts'
import { loadKit, SHOTS, type Kit } from '../index.ts'

let kit: Kit
export const ready = async () => {
  kit = await loadKit({ cast: ['milo', 'grumbo', 'dumpling'], crowd: true, worlds: ['bills'] })
}

const mount: MountGame = (ctx) => {
  const stage = kit.stage(ctx)
  const milo = kit.actor(stage, 'milo').arm(kit.gun('gobstopper')).play('run')
  milo.object.rotation.y = Math.PI
  stage.rig.cut(SHOTS.run)
  stage.caption('HE STOLE <b>DUMPLING!</b>')
  stage.say('why is it always my dog', milo)
  stage.script([[0.05, () => milo.arm(kit.gun('popgun'))]])
  return stage.play((dt) => {
    milo.object.position.z -= 7 * dt
    stage.rig.anchor.copy(milo.object.position)
  })
}
export default mount
