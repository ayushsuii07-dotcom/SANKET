import { expect, test } from "vitest";
import { isSilent, toWav } from "./wav";
test("silence is skipped and WAV size is right", () => {
  expect(isSilent([new Float32Array(100)])).toBe(true);
  expect(toWav([new Float32Array(100)], 16000).size).toBe(244);
});
