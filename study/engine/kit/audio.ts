// Brasswake sound/output and Ferrowind audio/audio. One context per page, never one per restart.
export class Audio {
    context: AudioContext | null = null
    wake() {
        try {
            this.context ??= new AudioContext()
            if (this.context.state !== 'running') {
                void this.context.resume().catch(() => null)
            }
        } catch {
            // A denied context must not block the start button.
        }
    }
    quiet() {
        void this.context?.suspend().catch(() => null)
    }
    dispose() {
        void this.context?.close().catch(() => null)
        this.context = null
    }
}
