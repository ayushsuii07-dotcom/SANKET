// Runs on the audio thread: resamples the mic to 16 kHz 16-bit PCM in 100 ms chunks.
class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.pos = 0; this.sum = 0; this.count = 0;
    this.out = new Int16Array(1600);
    this.n = 0; this.energy = 0;
  }
  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (const x of input) {
      this.sum += x; this.count++; this.pos++;
      if (this.pos < this.ratio) continue;
      this.pos -= this.ratio;
      const v = Math.max(-1, Math.min(1, this.sum / this.count));
      this.sum = 0; this.count = 0;
      this.out[this.n++] = v * 32767;
      this.energy += v * v;
      if (this.n === this.out.length) {
        const pcm = this.out.slice().buffer;
        this.port.postMessage({ pcm, level: Math.sqrt(this.energy / this.n) }, [pcm]);
        this.n = 0; this.energy = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm-worklet", PcmWorklet);
