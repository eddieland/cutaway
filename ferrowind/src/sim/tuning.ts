// Every movement constant, in one place. The values are docs/FEEL.md sections 1 and 2: change one only with a bot
// metric or a critic round behind it, and note it in NOTES.md. Units are in the names: Mps is meters per second,
// Mps2 meters per second squared, PerS a rate per second, M meters, Ticks simulation ticks at 120 Hz. A bare name is
// a ratio, a count or a cosine. The object is plain and mutable on purpose, so a tuning tool can sweep a value.

const DEG = Math.PI / 180

export const MOVE = {
    // ---- ground, air, jump (FEEL 1.1) ----------------------------------------------------------------------------
    runSpeedMps: 8.5,
    crouchSpeedMps: 4.25,
    groundAccelPerS: 12, // Quake form: accel * dt * wishSpeed
    frictionPerS: 6,
    stopSpeedMps: 2.5, // friction treats any slower speed as this one, so a stop is crisp
    restSpeedMps: 0.03, // below this the ground snaps you to rest
    gravityMps2: 20,
    jumpSpeedMps: 6.9,
    doubleJumpSpeedMps: 6.4,
    doubleJumpKeepUp: 0.25, // share of an upward speed a double jump keeps on top
    doubleJumpRedirectMps: 4.5,
    airAccelPerS: 3.5, // times runSpeed: the accel term never uses the cap
    airWishCapMps: 1.0, // caps the projection test only: this is what makes air strafing gain speed
    airLowSpeedMps: 4.5, // below this horizontal speed the cap is this, so a standing jump travels
    coyoteTicks: 18,
    jumpBufferTicks: 14,
    lazyHopTicks: 2, // grounded ticks before a held jump fires by itself
    lazyHopKeep: 0.9, // speed kept by that hop, never cut below run speed
    landGraceTicks: 3, // grounded ticks before friction starts: a hop pressed this late keeps its speed
    landPredictS: 0.1, // a double jump press this close to a landing waits for it instead
    landPredictM: 0.1,
    stepHeightM: 0.46,
    walkNormalY: 0.7, // steeper is not ground: no friction, surfable
    kickOffSpeedMps: 0.25, // leaving a plane faster than this is not standing on it
    steepHoldFraction: 0.85, // most of gravity's pull along a steep slope that holding into it can cancel
    groundProbeM: 0.03,
    eyeLerpSpeedMps: 8,
    eyeMaxLagM: 0.6, // most a run of step-ups may sink the eye below where it belongs
    knockbackTicks: 18,
    knockbackLiftMps: 1.0, // an upward impulse above this lifts the actor off the ground
    softSpeedMps: 24,
    softRatePerS: 1.0,

    // ---- slide (FEEL 1.2) ----------------------------------------------------------------------------------------
    slideMinSpeedMps: 6.0,
    slideBoostMps: 3.0,
    slideBoostCapMps: 12.5,
    slideBoostCooldownTicks: 240,
    slideDecelMps2: 3.0,
    slideSlopeGravity: 1.0, // share of gravity along the ground plane
    slideSteerRadPerS: 70 * DEG,
    slideEndSpeedMps: 4.0,

    // ---- wall-run and wall-jump (FEEL 1.3) -----------------------------------------------------------------------
    wallReachM: 0.35,
    wallProbeM: 0.5, // while running: farther than the attach reach, so a seam or a shallow bend does not drop you
    wallMaxNormalY: 0.2,
    wallChestM: 1.3, // the wall has to be there at this height above the feet: a crate edge is not a wall
    wallMinSpeedMps: 5.0,
    wallEndSpeedMps: 3.0,
    wallKeepFraction: 0.93,
    wallRunSpeedMps: 11.0,
    wallRunAccelMps2: 25,
    wallBrakeMps2: 12,
    wallAttachUpMps: 2.0,
    wallAttachMinUpMps: 1.0,
    wallAttachMaxUpMps: 3.5,
    wallGravityMax: 0.5,
    wallGravityRampTicks: 180,
    wallMaxFallMps: 9,
    wallRunTicks: 210,
    wallPushOffMps: 1.5,
    wallStickMps: 2.0,
    wallGapM: 0.012, // the hull rides this far off the wall, so its corners clear the vertices of a curved one
    wallJumpAwayMps: 6.5,
    wallJumpUpMps: 6.9,
    wallJumpForwardMps: 2.0,
    wallJumpForwardCapMps: 13.0,
    wallCoyoteTicks: 10,
    wallCooldownTicks: 30,
    wallMinAirTicks: 6,
    wallGroundClearM: 0.6, // no attach with walkable ground this close below
    wallHeadOnDot: 0.985, // velocity within 10 degrees of straight into the wall bounces, it does not run
    wallAwayDot: 0.5, // a wish direction more than this along the normal means "let go"
    wallAwayTicks: 6,
    wallBendDot: 0.8, // the normal may turn 37 degrees in a tick before the run breaks
    wallBendKeep: 0.6, // speed along the wall kept through a move that lost no more than this share of it
    wallSameDot: 0.9,
    wallSamePlaneM: 0.5,
    wallInputDeadzone: 0.25, // wish along the wall beyond this counts as forward or back held

    // ---- mantle (FEEL 1.4) ---------------------------------------------------------------------------------------
    mantleReachUpM: 1.3,
    mantleMinUpM: 0.46,
    mantleProbeM: 0.45,
    mantlePastLipM: 0.05, // the hull ends this far past the lip: its center 0.45 m in on a square ledge
    mantleBaseTicks: 22,
    mantleHeightTicks: 14, // added in proportion to height / reach
    mantleKeep: 0.85,
    mantleMinExitMps: 5.0,
    mantleCooldownTicks: 30,
    mantleFacingDot: 0.64, // wish and view each within 50 degrees of straight at the wall
    mantleStraightDot: 0.342, // an entry more than 70 degrees off leaves straight in
    mantleMaxFallMps: 12,
    // Bumping the wall under a ledge zeroes your speed a few ticks before the lip is in reach. The mantle hands back
    // the best horizontal speed of this many ticks, so the entry speed is the one you arrived with.
    mantleCarryTicks: 36,

    // ---- grapple (FEEL 1.5) --------------------------------------------------------------------------------------
    grappleRangeM: 25, // what the HUD promises
    grappleBiteM: 27, // what the hook forgives
    grappleHookSpeedMps: 80,
    grappleBufferTicks: 12, // a press this long before the cooldown ends still fires
    grappleEnemyPadM: 0.15, // the hook is this much fatter against an enemy capsule
    grappleChestM: 1.0, // the rope pulls from this height above the feet
    grappleAttachFallKeep: 0.4, // share of a downward speed kept on attach: the rope catches a fall
    grappleAttachLiftMps: 2.5, // attaching from the ground pops you off it
    grappleEnemyFlinchTicks: 30,
    grapplePullAccelMps2: 30,
    grapplePullMinMps: 10, // closing-speed target at attach
    grapplePullMaxMps: 20, // and after the ramp
    grapplePullRampTicks: 72,
    grapplePullMaxSpeedMps: 21, // the pull never raises total speed above max(this, current)
    // An anchor at or below chest height caps the pull lower: entry speed plus a gain, never under the minimum.
    grappleLowCapMinMps: 14,
    grappleLowGainMps: 7,
    grappleFullCapElev: 0.4, // sine of the rope's elevation at attach from which the full ceiling applies
    grappleSteepDirY: 0.7, // a rope steeper than this that pulls against your travel lets go
    grappleGravity: 0.35,
    grappleArmMps: 4, // closing this fast arms the passed-the-anchor release
    grappleNearM: 2.0,
    grappleNearEnemyM: 2.5,
    grappleMaxTicks: 300,
    grappleBlockedTicks: 6, // line from eye to anchor broken this long lets go
    // A tap is never a dead click: a button released early still holds the rope this long. Jump cancels at once.
    grappleMinHoldTicks: 18,
    grappleHopMinTicks: 12, // attached at least this long earns the release hop
    grappleReleaseHopMps: 3.0,
    grappleReleaseHopCapMps: 7.0,
    grappleExitUpMaxMps: 10,
    grappleCooldownTicks: 150, // after an attach of grappleFullCooldownTicks or longer
    grappleMissCooldownTicks: 36, // after a miss, and where a shorter attach starts from
    grappleFullCooldownTicks: 60,
}
