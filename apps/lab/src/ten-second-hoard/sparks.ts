/** Sparks and rings: what a burst, a grab and a blow leave in the air. A fixed number, the oldest is used again. */
const MANY = 700
const RINGS = 24

interface Spark {
    x: number
    y: number
    vx: number
    vy: number
    ageS: number
    lifeS: number
    r: number
    paint: string
}

export function createSparks() {
    const sparks = Array.from({ length: MANY }, (): Spark => ({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        ageS: 1,
        lifeS: 0,
        r: 1,
        paint: '#fff',
    }))
    const rings = Array.from({ length: RINGS }, () => ({ x: 0, y: 0, ageS: 1, lifeS: 0, r: 0, paint: '#fff' }))
    let nextSpark = 0
    let nextRing = 0
    // Only for looks, so it is apart from the seeded numbers that decide the game.
    let state = 7
    const random = () => {
        state = Math.imul(state, 48271) % 0x7fffffff
        return Math.abs(state) / 0x7fffffff
    }
    return {
        random,
        spray: (x: number, y: number, count: number, speed: number, paint: string, r = 2.4) => {
            for (let i = 0; i < count; i++) {
                const spark = sparks[nextSpark]
                nextSpark = (nextSpark + 1) % MANY
                if (spark !== undefined) {
                    const at = random() * Math.PI * 2
                    const fast = speed * (0.25 + 0.75 * random())
                    spark.x = x
                    spark.y = y
                    spark.vx = Math.cos(at) * fast
                    spark.vy = Math.sin(at) * fast
                    spark.ageS = 0
                    spark.lifeS = 0.25 + 0.5 * random()
                    spark.r = r * (0.5 + random())
                    spark.paint = paint
                }
            }
        },
        ring: (x: number, y: number, r: number, lifeS: number, paint: string) => {
            const ring = rings[nextRing]
            nextRing = (nextRing + 1) % RINGS
            if (ring !== undefined) {
                Object.assign(ring, { x, y, r, lifeS, paint, ageS: 0 })
            }
        },
        step: (dt: number) => {
            const drag = Math.exp(-3.2 * dt)
            for (const spark of sparks) {
                if (spark.ageS < spark.lifeS) {
                    spark.ageS += dt
                    spark.x += spark.vx * dt
                    spark.y += spark.vy * dt
                    spark.vx *= drag
                    spark.vy *= drag
                }
            }
            for (const ring of rings) {
                ring.ageS += dt
            }
        },
        draw: (pen: CanvasRenderingContext2D) => {
            pen.globalCompositeOperation = 'lighter'
            pen.lineCap = 'round'
            for (const spark of sparks) {
                if (spark.ageS < spark.lifeS) {
                    const left = 1 - spark.ageS / spark.lifeS
                    pen.globalAlpha = left
                    pen.strokeStyle = spark.paint
                    pen.lineWidth = spark.r * left
                    pen.beginPath()
                    pen.moveTo(spark.x, spark.y)
                    pen.lineTo(spark.x - spark.vx * 0.035, spark.y - spark.vy * 0.035)
                    pen.stroke()
                }
            }
            for (const ring of rings) {
                if (ring.ageS < ring.lifeS) {
                    const along = ring.ageS / ring.lifeS
                    pen.globalAlpha = (1 - along) ** 1.5
                    pen.strokeStyle = ring.paint
                    pen.lineWidth = Math.max(1, ring.r * 0.12 * (1 - along))
                    pen.beginPath()
                    pen.arc(ring.x, ring.y, ring.r * (1 - (1 - along) ** 3), 0, 7)
                    pen.stroke()
                }
            }
            pen.globalAlpha = 1
            pen.globalCompositeOperation = 'source-over'
        },
    }
}
