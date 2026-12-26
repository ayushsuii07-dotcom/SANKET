export const SIGN_STORAGE_KEY = "sanket.custom-static-signs.v1";
export const EXAMPLES_PER_SIGN = 5;
export const MAX_SAVED_SIGNS = 4;

export type Landmark = { x: number; y: number; z: number };

export interface SavedSign {
  id: string;
  name: string;
  samples: number[][];
}

const LANDMARK_COUNT = 21;
const VECTOR_LENGTH = LANDMARK_COUNT * 3;
const TWO_HAND_VECTOR_LENGTH = VECTOR_LENGTH * 2;
const MATCH_THRESHOLD = 0.38;
const MIN_CLASS_MARGIN = 0.055;

function isPose(value: unknown): value is number[] {
  return Array.isArray(value) && (value.length === VECTOR_LENGTH || value.length === TWO_HAND_VECTOR_LENGTH)
    && value.every((coordinate: unknown) => typeof coordinate === "number" && Number.isFinite(coordinate));
}

export function normalizeLandmarks(points: Landmark[]): number[] | null {
  if (points.length !== LANDMARK_COUNT
      || points.some(point => !Number.isFinite(point.x)
        || !Number.isFinite(point.y) || !Number.isFinite(point.z))) return null;

  const wrist = points[0];
  const middleMcp = points[9];
  const scale = Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y);
  if (scale < 0.00001) return null;

  const dx = (middleMcp.x - wrist.x) / scale;
  const dy = (middleMcp.y - wrist.y) / scale;
  return points.flatMap(point => {
    const relativeX = (point.x - wrist.x) / scale;
    const relativeY = (point.y - wrist.y) / scale;
    return [
      relativeX * dx + relativeY * dy,
      relativeY * dx - relativeX * dy,
      (point.z - wrist.z) / scale * 0.65,
    ];
  });
}

export function normalizeHandLandmarks(hands: Landmark[][]): number[] | null {
  if (hands.length === 1) return normalizeLandmarks(hands[0]);
  if (hands.length !== 2 || hands.some(hand => hand.length !== LANDMARK_COUNT
      || hand.some(point => !Number.isFinite(point.x)
        || !Number.isFinite(point.y) || !Number.isFinite(point.z)))) return null;

  // Keep the two hands in consistent screen order in the mirrored camera preview.
  const ordered = [...hands].sort((a, b) => b[0].x - a[0].x);
  const leftHand = ordered[0];
  const rightHand = ordered[1];
  const leftWrist = leftHand[0];
  const rightWrist = rightHand[0];
  const leftPalm = leftHand[9];
  const rightPalm = rightHand[9];
  const leftScale = Math.hypot(leftPalm.x - leftWrist.x, leftPalm.y - leftWrist.y);
  const rightScale = Math.hypot(rightPalm.x - rightWrist.x, rightPalm.y - rightWrist.y);
  const scale = (leftScale + rightScale) / 2;
  if (leftScale < 0.00001 || rightScale < 0.00001 || scale < 0.00001) return null;

  const origin = {
    x: (leftWrist.x + rightWrist.x) / 2,
    y: (leftWrist.y + rightWrist.y) / 2,
    z: (leftWrist.z + rightWrist.z) / 2,
  };
  const dx = (leftPalm.x - leftWrist.x) / leftScale;
  const dy = (leftPalm.y - leftWrist.y) / leftScale;
  return ordered.flatMap(hand => hand.flatMap(point => {
    const relativeX = (point.x - origin.x) / scale;
    const relativeY = (point.y - origin.y) / scale;
    return [
      relativeX * dx + relativeY * dy,
      relativeY * dx - relativeX * dy,
      (point.z - origin.z) / scale * 0.65,
    ];
  }));
}

export function classifyPose(pose: number[] | null, signs: SavedSign[]): string | null {
  return classifyPoseMatch(pose, signs)?.name ?? null;
}

export function classifyPoseMatch(pose: number[] | null, signs: SavedSign[]): { name: string; confidence: number } | null {
  if (!pose || (pose.length !== VECTOR_LENGTH && pose.length !== TWO_HAND_VECTOR_LENGTH) || signs.length === 0) return null;

  const bestBySign = signs.map(sign => ({
    name: sign.name,
    distance: Math.min(...sign.samples.map(sample => {
      if (sample.length !== pose.length) return Number.POSITIVE_INFINITY;
      let squaredDistance = 0;
      for (let i = 0; i < pose.length; i++) {
        const delta = pose[i] - sample[i];
        squaredDistance += delta * delta;
      }
      return Math.sqrt(squaredDistance / pose.length);
    })),
  })).sort((a, b) => a.distance - b.distance);

  const best = bestBySign[0];
  const runnerUp = bestBySign[1];
  if (best.distance > MATCH_THRESHOLD
      || (runnerUp && runnerUp.distance - best.distance < MIN_CLASS_MARGIN)) return null;
  const confidence = Math.round(Math.max(0, Math.min(99, (1 - best.distance / MATCH_THRESHOLD) * 100)));
  return { name: best.name, confidence };
}

export function parseSavedSigns(raw: string | null): SavedSign[] {
  if (raw === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Saved signs are unreadable. Clear this browser’s saved SANKET sign data and try again.");
  }
  if (!Array.isArray(value) || value.length > MAX_SAVED_SIGNS) {
    throw new Error("Saved sign data is invalid. Clear this browser’s saved SANKET sign data and try again.");
  }

  const names = new Set<string>();
  const signs = value.map((item): SavedSign => {
    if (typeof item !== "object" || item === null
        || !("id" in item) || typeof item.id !== "string" || !item.id
        || !("name" in item) || typeof item.name !== "string" || !item.name.trim()
        || !("samples" in item) || !Array.isArray(item.samples)
        || item.samples.length !== EXAMPLES_PER_SIGN) {
      throw new Error("Saved sign data is invalid. Clear this browser’s saved SANKET sign data and try again.");
    }
    const key = item.name.trim().toLocaleLowerCase();
    if (names.has(key)) {
      throw new Error("Saved sign names must be unique. Clear this browser’s saved SANKET sign data and try again.");
    }
    names.add(key);
    const samples = item.samples.map((sample: unknown) => {
      if (!isPose(sample)) {
        throw new Error("Saved sign examples are invalid. Clear this browser’s saved SANKET sign data and try again.");
      }
      return sample;
    });
    return { id: item.id, name: item.name.trim(), samples };
  });
  return signs;
}
