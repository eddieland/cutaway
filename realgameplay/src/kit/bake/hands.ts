// Five hands every body shares. They travel unpainted: the page tints them for their owner.

import type { Bundle } from '../format.ts'
import type { HandShape } from '../pose.ts'
import { blend, egg, limb, sculpt, SKIN, type Sdf } from './sdf.ts'
import { thin } from './thin.ts'

const palm = egg([0, 0.11, -0.01], [0.12, 0.12, 0.09])
const curled = [limb([-0.075, 0.19, 0], [-0.075, 0.12, 0.09], 0.05), limb([0, 0.2, 0], [0, 0.125, 0.095], 0.052)]
const HANDS: Record<HandShape, Sdf> = {
  open: blend(0.022, egg([0, 0.11, 0], [0.115, 0.115, 0.075]), limb([-0.065, 0.16, 0], [-0.125, 0.33, 0.03], 0.05, 0.052), limb([0, 0.18, 0], [0, 0.375, 0.03], 0.052, 0.054), limb([0.065, 0.16, 0], [0.125, 0.33, 0.03], 0.05, 0.052), limb([0.07, 0.07, 0.02], [0.215, 0.15, 0.06], 0.052, 0.052)),
  relax: blend(0.02, egg([0, 0.11, 0], [0.11, 0.115, 0.08]), limb([-0.06, 0.17, 0.01], [-0.07, 0.27, 0.09], 0.05), limb([0, 0.18, 0.01], [0, 0.29, 0.09], 0.052), limb([0.06, 0.17, 0.01], [0.07, 0.27, 0.09], 0.05), limb([0.07, 0.07, 0.03], [0.14, 0.17, 0.1], 0.05)),
  fist: blend(0.02, palm, ...curled, limb([0.075, 0.19, 0], [0.075, 0.12, 0.09], 0.05), limb([0.1, 0.06, 0.05], [-0.01, 0.075, 0.13], 0.045)),
  point: blend(0.025, palm, ...curled, limb([0.07, 0.17, 0], [0.075, 0.41, 0.01], 0.052, 0.054), limb([0.09, 0.06, 0.05], [0, 0.085, 0.13], 0.045)),
  thumb: blend(0.025, palm, ...curled, limb([0.075, 0.19, 0], [0.075, 0.12, 0.09], 0.05), limb([0.09, 0.09, 0.03], [0.24, 0.16, 0.05], 0.052, 0.058)),
}

export const hands = (): Bundle => ({
  nodes: Object.fromEntries(Object.entries(HANDS).map(([k, f]) => [k, thin(sculpt(f, [-0.24, -0.06, -0.16], [0.32, 0.5, 0.26], { cell: 0.017, paint: '#ffffff', mat: SKIN, ao: 0.07 }), 790, 0.003)])),
  grids: {},
})
