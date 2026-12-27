// Seconds on the tide clock. A respite spends swimmer ticks without advancing the tide.
export const tide = {
    minnows: 44,
    slack: 66,
    offWatch: 85,
    hem: 103,
    anchor: 120,
    sounding: 137,
    vanishing: 156,
    back: 173,
    backwash: 188,
    lull: 205,
    shade: 226,
    stern: 246,
    undertow: 264,
    lip: 286,
    open: 307,
    measure: 330,
    gather: 360,
    below: 382,
    dark: 398,
    end: 402,
}
export const pace = {
    hz: 60,
    strokeS: 1.28,
    speedMps: 2.35,
    diveMps: 1.55,
    lungsS: 28,
    holdS: 0.38,
    kickS: 1.05,
    kickMps: 3.8,
    assistS: 0.45,
    refillS: 5,
    glideS: 0.72,
    idleS: 7,
    ringRadiusM: 1.65,
}

export const course = {
    pairS: 4.3,
    duetM: 4.25,
    readingOff: 325,
    counterS: 3,
    tensionS: 6,
    cheerS: 3.2,
    heaveS: 9,
    liftM: 2.4,
    coastS: 2.2,
    restS: 7,
    lightS: 6,
    chaseS: 2.4,
    lullInS: 5,
    lullOutS: 6,
    shadeWidthM: 13,
    shadowSpeed: 1.23,
    sandS: 9,
    crossingS: 12,
    sweepM: 110,
    radiusM: 180,
    foldS: 17,
}

// Each hold can postpone the tide once. Seven holds together buy 79 seconds.
export const reprieve = { boat: 14, pier: 16, pen: 11, bell: 12, kite: 9, dive: 10, float: 7 }
export const actions = {
    beachM: 7,
    exitS: 0.95,
    stillS: 11,
    replyS: 4.6,
    reachM: 3.8,
    graceS: 3,
    breakS: 9,
    returnS: 5,
    lastCall: 352,
}

export const mix = {
    master: 0.62,
    sea: 0.33,
    breeze: 0.11,
    breath: 0.26,
    heart: 0.145,
    drone: 0.074,
    gull: 0.034,
    inhaleS: 4.9,
    restBpm: 59,
    swimBpm: 102,
    deepBpm: 116,
    lowHz: 41,
}

// Seconds relative to the first measured fold and the final descent.
export const finalRun = {
    pull: 318,
    descent: 346,
    release: 353,
    framing: 361,
    sailBelow: 379,
    diveInS: 6,
    releaseS: 14,
    reachAir: 350,
    lastBreath: 355,
    breatheS: 19,
    sinkM: 42,
    closeInS: 18,
    closedS: 35,

    letGoS: 29,
    lookUpS: 12,
    dimS: 11,
    depthM: 5.4,
}

// Elapsed swimmer seconds. The wheel never buys time on the tide.
export const strain = {
    haulS: 3.8,
    catchS: 1.15,
    latchS: 2.28,
    slipS: 2.68,
    tearOn: 4,
    extraAir: 0.136,
    weaker: 0.13,
    printS: 1.8,
    boardS: 3.6,
    driftS: 6.4,
    fallS: 8,
}
