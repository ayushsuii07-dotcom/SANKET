"""Groq transcription engine with local voice activity detection."""
import io
import threading
import wave

import numpy as np

from . import config


def encode_wav(audio: np.ndarray) -> bytes:
    pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(config.SAMPLE_RATE)
        wav.writeframes(pcm.tobytes())
    return output.getvalue()


class Engine:
    def __init__(self, client=None):
        if client is None:
            if not config.GROQ_API_KEY:
                raise RuntimeError("Set GROQ_API_KEY before starting the speech server.")
            import httpx
            client = httpx.Client(
                base_url="https://api.groq.com/openai/v1",
                headers={"Authorization": f"Bearer {config.GROQ_API_KEY}"},
                timeout=60.0,
            )

        from faster_whisper.vad import VadOptions, get_speech_timestamps

        self.client = client
        self.model_name = config.GROQ_MODEL
        self.lock = threading.Lock()
        options = VadOptions(min_silence_duration_ms=200, speech_pad_ms=100)
        self.detect_speech = lambda audio: get_speech_timestamps(audio, options)

    @staticmethod
    def _language_hint(language):
        return {
            "auto": "The speech may be English, Nepali, or a mixture of both.",
            "ne": "The speech is Nepali.",
            "en": "The speech is English.",
        }[language]

    def transcribe(self, audio: np.ndarray, language: str = "auto") -> dict:
        data = {"model": self.model_name}
        if language != "auto":
            data["language"] = "ne" if language == "ne" else "en"
        if config.TRANSCRIPTION_PROMPT:
            data["prompt"] = f"{config.TRANSCRIPTION_PROMPT} {self._language_hint(language)}"
        with self.lock:
            response = self.client.post(
                "/audio/transcriptions",
                data=data,
                files={"file": ("audio.wav", encode_wav(audio), "audio/wav")},
            )
            response.raise_for_status()
        text = response.json()["text"].strip()
        if language == "auto":
            chosen = "ne" if any("\u0900" <= char <= "\u097f" for char in text) else "en"
        else:
            chosen = language
        return {"text": text, "language": chosen, "probability": None}
