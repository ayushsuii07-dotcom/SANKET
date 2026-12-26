"""Cuts a live audio stream into utterances using a voice activity detector."""
from typing import Callable

import numpy as np

SR = 16_000


class Segmenter:
    def __init__(self, detect_speech: Callable[[np.ndarray], list],
                 silence_s=0.7, max_s=12.0, check_s=0.4, pad_s=0.2, min_s=0.25):
        self.detect = detect_speech  # returns [{"start": sample, "end": sample}, ...]
        self.silence = int(silence_s * SR)
        self.max = int(max_s * SR)
        self.check = int(check_s * SR)
        self.pad = int(pad_s * SR)
        self.min = int(min_s * SR)
        self.reset()

    def reset(self):
        self.buf = np.zeros(0, dtype=np.float32)
        self.unchecked = 0
        self.speaking = False

    def feed(self, samples: np.ndarray) -> list:
        """Add audio. Returns a list of finished utterances (often empty)."""
        self.buf = np.concatenate([self.buf, samples])
        self.unchecked += len(samples)
        if self.unchecked < self.check:
            return []
        self.unchecked = 0

        stamps = self.detect(self.buf)
        if not stamps:                       # silence or noise only: discard it
            self.speaking = False
            self.buf = self.buf[-SR // 2:]
            return []

        # Drop leading silence.
        offset = max(0, stamps[0]["start"] - self.pad)
        self.buf = self.buf[offset:]
        stamps = [{"start": s["start"] - offset, "end": s["end"] - offset} for s in stamps]

        trailing = len(self.buf) - stamps[-1]["end"]
        self.speaking = trailing < self.silence
        if not self.speaking:                # speaker paused: utterance is complete
            return self._cut(stamps[-1]["end"])
        if len(self.buf) >= self.max:        # long speech: cut at the latest small gap
            end = stamps[-2]["end"] if len(stamps) > 1 else len(self.buf)
            return self._cut(end)
        return []

    def _cut(self, end: int) -> list:
        utterance = self.buf[:end + self.pad].copy()
        self.buf = self.buf[end:]
        return [utterance] if end >= self.min else []

    def flush(self) -> list:
        """Called on Pause/Stop so the last words are not lost."""
        stamps = self.detect(self.buf) if len(self.buf) >= self.min else []
        out = [self.buf.copy()] if stamps else []
        self.reset()
        return out
