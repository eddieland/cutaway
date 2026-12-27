// Bound every vertex of the sector, including triangles that cross a grid line.
// Built once. The old uniform radius had to fit a whole mountain even for a flat bank.
export function bounds(vertices: number[], indices: number[], start: number, count: number) {
    let east = -Infinity,
        high = -Infinity,
        low = Infinity,
        north = Infinity,
        south = -Infinity,
        west = Infinity
    for (let i = start; i < start + count; i++) {
        const k = (indices[i] ?? 0) * 9
        const x = vertices[k] ?? 0,
            y = vertices[k + 1] ?? 0,
            z = vertices[k + 2] ?? 0
        west = Math.min(west, x)
        east = Math.max(east, x)
        low = Math.min(low, y)
        high = Math.max(high, y)
        north = Math.min(north, z)
        south = Math.max(south, z)
    }
    // Allow for wind and water.
    return {
        x: (west + east) / 2,
        y: (high + low) / 2,
        z: (north + south) / 2,
        r: Math.hypot(east - west, high - low, south - north) * 0.5 + 1,
    }
}
