import { describe, expect, test } from "vitest";
import {
  classifyPose,
  classifyPoseMatch,
  EXAMPLES_PER_SIGN,
  normalizeHandLandmarks,
  normalizeLandmarks,
  parseSavedSigns,
} from "./signClassifier";

function pose(offset = 0) {
  const points = Array.from({ length: 21 }, (_, index) => ({
    x: index % 5 * 0.1,
    y: Math.floor(index / 5) * 0.1 + 0.2,
    z: index * 0.005,
  }));
  for (const index of [6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20]) {
    points[index].x += offset * 0.5;
    points[index].y += offset;
  }
  return normalizeLandmarks(points)!;
}

function twoHandPose(gap = 0.8) {
  const makeHand = (xOffset: number) => Array.from({ length: 21 }, (_, index) => ({
    x: xOffset + index % 5 * 0.1,
    y: Math.floor(index / 5) * 0.1 + 0.2,
    z: index * 0.005,
  }));
  return normalizeHandLandmarks([makeHand(-gap / 2), makeHand(gap / 2)])!;
}

describe("static sign pose matching", () => {
  test("normalizes translation and scale changes in camera position", () => {
    const original = Array.from({ length: 21 }, (_, index) => ({
      x: index % 5 * 0.1,
      y: Math.floor(index / 5) * 0.1 + 0.2,
      z: index * 0.005,
    }));
    const movedAndResized = original.map(point => ({
      x: point.x * 2 + 3,
      y: point.y * 2 - 1,
      z: point.z * 2,
    }));

    const normalized = normalizeLandmarks(original)!;
    const transformed = normalizeLandmarks(movedAndResized)!;
    expect(transformed).toHaveLength(normalized.length);
    transformed.forEach((coordinate, index) => {
      expect(Math.abs(coordinate - normalized[index])).toBeLessThan(1e-12);
    });
  });

  test("normalizes a small in-plane hand rotation", () => {
    const original = Array.from({ length: 21 }, (_, index) => ({
      x: index % 5 * 0.1,
      y: Math.floor(index / 5) * 0.1 + 0.2,
      z: index * 0.005,
    }));
    const wrist = original[0];
    const angle = Math.PI / 12;
    const rotated = original.map(point => ({
      x: wrist.x + (point.x - wrist.x) * Math.cos(angle) - (point.y - wrist.y) * Math.sin(angle),
      y: wrist.y + (point.x - wrist.x) * Math.sin(angle) + (point.y - wrist.y) * Math.cos(angle),
      z: point.z,
    }));

    const normalized = normalizeLandmarks(original)!;
    const normalizedRotated = normalizeLandmarks(rotated)!;
    for (let index = 0; index < normalized.length; index++) {
      expect(Math.abs(normalized[index] - normalizedRotated[index])).toBeLessThan(0.02);
    }
  });

  test("normalizes, matches and distinguishes two-hand poses", () => {
    const saved = [{
      id: "together",
      name: "Together",
      samples: Array.from({ length: EXAMPLES_PER_SIGN }, () => twoHandPose()),
    }];
    const together = twoHandPose();

    expect(together).toHaveLength(126);
    expect(classifyPose(together, saved)).toBe("Together");
    expect(classifyPose(pose(), saved)).toBeNull();
    expect(classifyPose(twoHandPose(1.8), saved)).toBeNull();

    const leftHand = Array.from({ length: 21 }, (_, index) => ({
      x: index % 5 * 0.1,
      y: Math.floor(index / 5) * 0.1 + 0.2,
      z: index * 0.005,
    }));
    const rightHand = leftHand.map(point => ({ ...point, x: point.x + 0.8 }));
    const translatedAndResized = [leftHand, rightHand].map(hand => hand.map(point => ({
      x: point.x * 1.5 + 2,
      y: point.y * 1.5 - 1,
      z: point.z * 1.5,
    })));
    const normalized = normalizeHandLandmarks([leftHand, rightHand])!;
    const transformed = normalizeHandLandmarks(translatedAndResized)!;
    transformed.forEach((coordinate, index) => {
      expect(Math.abs(coordinate - normalized[index])).toBeLessThan(1e-12);
    });
  });

  test("matches a saved pose and rejects unknown or ambiguous poses", () => {
    const saved = [
      { id: "yes", name: "Yes", samples: [pose(), pose(0.001), pose(-0.001), pose(0.002), pose(-0.002)] },
      { id: "no", name: "No", samples: [pose(1), pose(1.001), pose(0.999), pose(1.002), pose(0.998)] },
    ];

    expect(classifyPose(pose(0.001), saved)).toBe("Yes");
    expect(classifyPose(null, saved)).toBeNull();
    expect(classifyPose(pose(3), saved)).toBeNull();
    expect(classifyPose(pose(), [
      saved[0],
      { id: "copy", name: "Copy", samples: saved[0].samples },
    ])).toBeNull();
    expect(classifyPoseMatch(pose(0.001), saved)).toEqual(expect.objectContaining({ name: "Yes", confidence: expect.any(Number) }));
  });

  test("validates persisted examples and requires five samples per sign", () => {
    const valid = [{
      id: "hello",
      name: "Hello",
      samples: Array.from({ length: EXAMPLES_PER_SIGN }, () => pose()),
    }, {
      id: "together",
      name: "Together",
      samples: Array.from({ length: EXAMPLES_PER_SIGN }, () => twoHandPose()),
    }];
    expect(parseSavedSigns(JSON.stringify(valid))).toEqual(valid);
    expect(parseSavedSigns(null)).toEqual([]);
    expect(() => parseSavedSigns(JSON.stringify([{ ...valid[0], samples: [pose()] }]))).toThrow(/invalid/i);
  });
});
