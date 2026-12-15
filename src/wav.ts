export function isSilent(parts: Float32Array[]) {
  let sum = 0, n = 0;
  for (const p of parts) for (const s of p) { sum += s * s; n++; }
  return !n || Math.sqrt(sum / n) < 0.01;
}

export function toWav(parts: Float32Array[], rate: number) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const view = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); view.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  str(36, "data"); view.setUint32(40, n * 2, true);
  let o = 44;
  for (const p of parts) for (const s of p) { view.setInt16(o, Math.max(-1, Math.min(1, s)) * 0x7fff, true); o += 2; }
  return new Blob([view], { type: "audio/wav" });
}
