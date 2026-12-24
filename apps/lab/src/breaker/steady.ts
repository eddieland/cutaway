/** A rider that keeps to the middle of the face: it shows the wave on a phone, and the bots start from it. */
import type { Hands, Rider } from './rider.ts'
import { footAt } from './wave.ts'

/** Eyes stay on the way out, however the board turns. */
export const eyesAhead = (rider: Rider): number =>
    Math.max(-0.7, Math.min(0.7, Math.atan2(rider.vz, Math.max(1, rider.vx))))

/** Eyes on the path, plus a turn toward the height it wants: 0 the foot, 1 the lip. */
export function steerToward(rider: Rider, hands: Hands, up: number, quick: number): void {
    if (rider.contact < 0.3) {
        // In the air: eyes along the crest, and lean to where the wall will be.
        const want = (footAt(rider.x + rider.vx) + 45 - rider.z) * 0.6
        hands.yaw = eyesAhead(rider) + (want > rider.vz ? 0.03 : -0.03)
        hands.side = want > rider.vz ? 1 : -1
        return
    }
    const climb = rider.vy / Math.max(10, Math.hypot(rider.vx, rider.vy, rider.vz))
    hands.yaw = eyesAhead(rider) + Math.max(-0.28, Math.min(0.28, (up - rider.up) * quick - climb * 0.35))
    hands.side = 1
}

export function steadyMind(rider: Rider, hands: Hands): void {
    steerToward(rider, hands, 0.62, 0.8)
}
