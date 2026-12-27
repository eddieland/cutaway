// Wavenumbers in rad/m. A directional deep-water spectrum in three bands.
// Keep the energy of the shortest waves small, since their slopes add up.
function cascade(count: number, wavelength: number, amplitude: number, seed: number) {
    return Array.from({ length: count }, (_, i) => {
        const k = (2 * Math.PI) / (wavelength * Math.pow(0.31, (i + 0.26) / count))
        const a = 0.47 + Math.sin((i + seed) * 2.39996) * 0.9 + (i % 3 === 0 ? Math.PI * 0.7 : 0)
        return {
            x: k * Math.cos(a),
            z: k * Math.sin(a),
            omega: Math.sqrt(9.807 * k),
            phase: (i * 9.17 + seed) * 1.762,
            energy: amplitude * (1 - (i / count) * 0.57) * (0.79 + 0.21 * Math.cos(i * 4.65)),
        }
    })
}
export const spectrum = [...cascade(6, 7.9, 0.062, 3), ...cascade(7, 2.02, 0.019, 11), ...cascade(7, 0.65, 0.0064, 26)]
