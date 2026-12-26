"""Tests the plumbing with fake services (no API calls). It does NOT measure accuracy.
Run from speech-to-text/:  python -m unittest discover -s tests -v
"""
import asyncio
import json
import io
import threading
import unittest
import wave
import httpx
from unittest.mock import patch

import numpy as np
from types import SimpleNamespace

from app import config
from app.engine import Engine, encode_wav
from app.segmenter import SR, Segmenter
from app.server import ConnectionLimiter, client_ip, create_app, transcription_error_message


def fake_vad(audio):
    idx = np.flatnonzero(np.abs(audio) > 0.1)
    return [{"start": int(idx[0]), "end": int(idx[-1]) + 1}] if len(idx) else []


def tone(seconds):
    return np.full(int(seconds * SR), 0.5, dtype=np.float32)


def quiet(seconds):
    return np.zeros(int(seconds * SR), dtype=np.float32)


def feed(seg, audio):
    out = []
    for i in range(0, len(audio), 1600):
        out += seg.feed(audio[i:i + 1600])
    return out


class SegmenterTests(unittest.TestCase):
    def test_silence_produces_nothing(self):
        seg = Segmenter(fake_vad)
        self.assertEqual(feed(seg, quiet(5)), [])
        self.assertLessEqual(len(seg.buf), SR)

    def test_pause_ends_utterance(self):
        out = feed(Segmenter(fake_vad), np.concatenate([quiet(1), tone(2), quiet(2)]))
        self.assertEqual(len(out), 1)
        self.assertAlmostEqual(len(out[0]) / SR, 2.4, delta=0.1)

    def test_long_speech_is_split(self):
        self.assertEqual(len(feed(Segmenter(fake_vad), tone(26))), 2)

    def test_flush_keeps_last_words(self):
        seg = Segmenter(fake_vad)
        feed(seg, tone(1))
        self.assertEqual(len(seg.flush()), 1)


class EngineRuleTests(unittest.TestCase):
    def test_audio_is_encoded_as_mono_16khz_wav(self):
        import io
        import wave

        with wave.open(io.BytesIO(encode_wav(tone(0.1))), "rb") as wav:
            self.assertEqual(wav.getnchannels(), 1)
            self.assertEqual(wav.getframerate(), SR)
            self.assertEqual(wav.getsampwidth(), 2)
            self.assertEqual(wav.getnframes(), int(0.1 * SR))

    def test_transcribe_sends_wav_to_groq(self):
        request = {}
        def post(path, **kwargs):
            request.update(path=path, **kwargs)
            return SimpleNamespace(
                raise_for_status=lambda: None,
                json=lambda: {"text": "नमस्ते"},
            )
        client = SimpleNamespace(post=post)
        engine = Engine.__new__(Engine)
        engine.client = client
        engine.model_name = "test-model"
        engine.lock = threading.Lock()

        result = engine.transcribe(tone(0.1))

        self.assertEqual(result["text"], "नमस्ते")
        self.assertEqual(result["language"], "ne")
        self.assertEqual(request["path"], "/audio/transcriptions")
        self.assertEqual(request["data"]["model"], "test-model")
        filename, wav_bytes, mime_type = request["files"]["file"]
        self.assertEqual(filename, "audio.wav")
        self.assertEqual(mime_type, "audio/wav")
        with wave.open(io.BytesIO(wav_bytes), "rb") as wav:
            self.assertEqual(wav.getframerate(), SR)

    def test_engine_requires_groq_api_key(self):
        with patch.object(config, "GROQ_API_KEY", None):
            with self.assertRaisesRegex(RuntimeError, "GROQ_API_KEY"):
                Engine()

    def test_transcription_errors_explain_auth_rate_limit_and_network_failures(self):
        request = httpx.Request("POST", "https://api.groq.com/openai/v1/audio/transcriptions")
        unauthorized = httpx.HTTPStatusError(
            "unauthorized", request=request, response=httpx.Response(401, request=request),
        )
        limited = httpx.HTTPStatusError(
            "rate limited", request=request, response=httpx.Response(429, request=request),
        )
        offline = httpx.ConnectError("offline", request=request)

        self.assertIn("API key", transcription_error_message(unauthorized))
        self.assertIn("quota", transcription_error_message(limited))
        self.assertIn("internet connection", transcription_error_message(offline))


class FakeEngine:
    model_name = "fake"
    detect_speech = staticmethod(fake_vad)

    def transcribe(self, audio, language):
        return {"text": "नमस्ते", "language": "ne", "probability": None}


async def run_socket(incoming, origin="http://localhost:8001"):
    app, sent, inbox = create_app(FakeEngine()), [], asyncio.Queue()
    for message in [{"type": "websocket.connect"}, *incoming]:
        inbox.put_nowait(message)

    async def send(message):
        sent.append(message)
        if '"flushed"' in message.get("text", ""):
            inbox.put_nowait({"type": "websocket.disconnect", "code": 1000})

    scope = {"type": "websocket", "path": "/ws", "root_path": "", "query_string": b"",
             "headers": [(b"host", b"localhost:8001"), (b"origin", origin.encode())]}
    await asyncio.wait_for(app(scope, inbox.get, send), 5)
    return sent


class SocketTests(unittest.TestCase):
    def test_audio_to_text(self):
        pcm = (np.concatenate([tone(1), quiet(1.5)]) * 32767).astype("<i2").tobytes()
        chunks = [{"type": "websocket.receive", "bytes": pcm[i:i + 3200]}
                  for i in range(0, len(pcm), 3200)]
        flush = {"type": "websocket.receive", "text": '{"type": "flush"}'}
        sent = asyncio.run(run_socket([*chunks, flush]))
        types = [json.loads(m["text"])["type"] for m in sent if "text" in m]
        self.assertEqual(types[0], "ready")
        self.assertIn("transcript", types)
        self.assertLess(types.index("transcript"), types.index("flushed"))

    def test_foreign_website_is_refused(self):
        sent = asyncio.run(run_socket([], origin="https://example.com"))
        self.assertEqual(sent[0]["type"], "websocket.close")


class ConnectionLimiterTests(unittest.IsolatedAsyncioTestCase):
    async def test_limits_active_sessions_and_hourly_reconnects(self):
        limiter = ConnectionLimiter(max_active=2, max_per_ip=1, max_per_hour=2)

        self.assertTrue(await limiter.acquire("203.0.113.1"))
        self.assertFalse(await limiter.acquire("203.0.113.1"))
        self.assertTrue(await limiter.acquire("203.0.113.2"))
        self.assertFalse(await limiter.acquire("203.0.113.3"))

        await limiter.release("203.0.113.1")
        self.assertTrue(await limiter.acquire("203.0.113.1"))
        await limiter.release("203.0.113.1")
        await limiter.release("203.0.113.2")
        self.assertFalse(await limiter.acquire("203.0.113.1"))

    def test_uses_last_forwarded_address_for_render_proxy(self):
        ws = SimpleNamespace(
            headers={"x-forwarded-for": "198.51.100.9, 203.0.113.4"},
            client=SimpleNamespace(host="127.0.0.1"),
        )
        self.assertEqual(client_ip(ws), "203.0.113.4")


class HealthTests(unittest.IsolatedAsyncioTestCase):
    async def test_health_allows_the_configured_website_origin(self):
        origin = "https://sanket-rho.vercel.app"
        config.ALLOWED_ORIGINS.add(origin)
        try:
            app = create_app(FakeEngine())
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://localhost:8001") as client:
                response = await client.get("/health", headers={"Origin": origin})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers.get("access-control-allow-origin"), origin)
        finally:
            config.ALLOWED_ORIGINS.remove(origin)


if __name__ == "__main__":
    unittest.main()
