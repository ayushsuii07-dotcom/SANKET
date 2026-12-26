"""SANKET speech service: static page, health check, and transcription WebSocket."""
import asyncio
import contextlib
import ipaddress
import json
import logging
import time
from collections import deque
from pathlib import Path

import httpx
import numpy as np
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse
from starlette.routing import Mount, Route, WebSocketRoute
from starlette.staticfiles import StaticFiles
from starlette.websockets import WebSocket, WebSocketDisconnect

from . import config
from .segmenter import Segmenter

log = logging.getLogger("stt")
STATIC = Path(__file__).resolve().parent.parent / "static"
MAX_PENDING = 8
MAX_FRAME_BYTES = 64_000
RATE_WINDOW_SECONDS = 60 * 60
MAX_TRACKED_IPS = 10_000


class ConnectionLimiter:
    def __init__(self, max_active=None, max_per_ip=None, max_per_hour=None):
        self.max_active = max_active or config.MAX_ACTIVE_CONNECTIONS
        self.max_per_ip = max_per_ip or config.MAX_CONNECTIONS_PER_IP
        self.max_per_hour = max_per_hour or config.MAX_CONNECTIONS_PER_HOUR
        self.active = 0
        self.active_by_ip: dict[str, int] = {}
        self.attempts: dict[str, deque[float]] = {}
        self.lock = asyncio.Lock()

    async def acquire(self, ip: str) -> bool:
        now = time.monotonic()
        async with self.lock:
            attempts = self.attempts.get(ip)
            if attempts is None:
                if len(self.attempts) >= MAX_TRACKED_IPS:
                    self._prune(now)
                if len(self.attempts) >= MAX_TRACKED_IPS:
                    return False
                attempts = self.attempts[ip] = deque()
            while attempts and now - attempts[0] >= RATE_WINDOW_SECONDS:
                attempts.popleft()
            if (len(attempts) >= self.max_per_hour
                    or self.active >= self.max_active
                    or self.active_by_ip.get(ip, 0) >= self.max_per_ip):
                return False
            attempts.append(now)
            self.active += 1
            self.active_by_ip[ip] = self.active_by_ip.get(ip, 0) + 1
            return True

    async def release(self, ip: str) -> None:
        async with self.lock:
            active = self.active_by_ip.get(ip, 0)
            if not active:
                return
            self.active -= 1
            if active == 1:
                del self.active_by_ip[ip]
            else:
                self.active_by_ip[ip] = active - 1

    def _prune(self, now: float) -> None:
        for ip, attempts in tuple(self.attempts.items()):
            while attempts and now - attempts[0] >= RATE_WINDOW_SECONDS:
                attempts.popleft()
            if not attempts and ip not in self.active_by_ip:
                del self.attempts[ip]


def client_ip(ws: WebSocket) -> str:
    forwarded = ws.headers.get("x-forwarded-for", "")
    for address in reversed(forwarded.split(",")):
        try:
            return str(ipaddress.ip_address(address.strip()))
        except ValueError:
            continue
    return ws.client.host if ws.client else "unknown"


def transcription_error_message(error: Exception) -> str:
    if isinstance(error, httpx.HTTPStatusError):
        status = error.response.status_code
        if status in (401, 403):
            return f"Groq rejected the API key or account access (HTTP {status}). Check your key and account."
        if status == 429:
            return "Groq rate limit or usage quota reached (HTTP 429). Check your Groq account and try again."
        return f"Groq transcription failed (HTTP {status}). Check the model and request settings."
    if isinstance(error, httpx.RequestError):
        return "Could not reach Groq. Check your internet connection and try again."
    return "Transcription failed. Check the speech service terminal for details."


async def stt_socket(ws: WebSocket):
    if ws.headers.get("origin") not in config.ALLOWED_ORIGINS:
        await ws.close(code=1008)
        return
    ip = client_ip(ws)
    limiter = ws.app.state.connection_limiter
    if not await limiter.acquire(ip):
        await ws.close(code=1013)
        return

    task = None
    try:
        await ws.accept()
        engine = ws.app.state.engine
        segmenter = Segmenter(engine.detect_speech)
        queue: asyncio.Queue = asyncio.Queue()
        language, generation, speaking = "auto", 0, False
        session_audio_seconds = 0

        async def worker():
            while True:
                item = await queue.get()
                if item is None:
                    await ws.send_json({"type": "flushed"})
                    continue
                audio, lang, gen = item
                if gen != generation:
                    continue
                started = time.perf_counter()
                try:
                    result = await asyncio.to_thread(engine.transcribe, audio, lang)
                except Exception as error:
                    log.exception("transcription failed")
                    await ws.send_json({"type": "error",
                                        "message": transcription_error_message(error)})
                    result = None
                if result and result["text"] and gen == generation:
                    await ws.send_json({"type": "transcript", "gen": gen, **result,
                                        "audio_s": round(len(audio) / config.SAMPLE_RATE, 1),
                                        "took_s": round(time.perf_counter() - started, 1)})
                await ws.send_json({"type": "pending", "count": queue.qsize()})

        async def enqueue(utterances):
            nonlocal session_audio_seconds
            for audio in utterances:
                if queue.qsize() >= MAX_PENDING:
                    await ws.send_json({"type": "error", "message":
                        "Transcription is falling behind; a phrase was skipped. Wait for it to catch up."})
                    continue
                duration = len(audio) / config.SAMPLE_RATE
                if session_audio_seconds + duration > config.MAX_AUDIO_SECONDS_PER_SESSION:
                    await ws.send_json({"type": "error", "message":
                        "This session reached its audio limit. Start a new session to continue."})
                    await ws.close(code=1008)
                    return False
                session_audio_seconds += duration
                queue.put_nowait((audio, language, generation))
                await ws.send_json({"type": "pending", "count": queue.qsize()})
            return True

        task = asyncio.create_task(worker())
        await ws.send_json({"type": "ready", "model": engine.model_name})
        while True:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                break
            data = message.get("bytes")
            if data is not None:
                if len(data) % 2 or len(data) > MAX_FRAME_BYTES:
                    continue
                pcm = np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768.0
                if not await enqueue(segmenter.feed(pcm)):
                    break
                if segmenter.speaking != speaking:
                    speaking = segmenter.speaking
                    await ws.send_json({"type": "vad", "speaking": speaking})
                continue
            try:
                command = json.loads(message.get("text") or "")
                kind = command["type"]
            except (ValueError, KeyError, TypeError):
                continue
            if kind == "flush":
                if not await enqueue(segmenter.flush()):
                    break
                speaking = False
                queue.put_nowait(None)
            elif kind == "clear" and isinstance(command.get("gen"), int):
                generation, speaking = command["gen"], False
                segmenter.reset()
            elif kind == "language" and command.get("value") in ("auto", "ne", "en"):
                language = command["value"]
    except WebSocketDisconnect:
        pass
    finally:
        if task is not None:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task
        await limiter.release(ip)


async def health(request):
    return JSONResponse({
        "status": "ok",
        "model": request.app.state.engine.model_name,
        "limits": {
            "active": config.MAX_ACTIVE_CONNECTIONS,
            "per_ip": config.MAX_CONNECTIONS_PER_IP,
            "per_hour": config.MAX_CONNECTIONS_PER_HOUR,
            "audio_seconds_per_session": config.MAX_AUDIO_SECONDS_PER_SESSION,
        },
    })


def create_app(engine=None) -> Starlette:
    @contextlib.asynccontextmanager
    async def lifespan(app):
        if engine is None:
            from .engine import Engine
            print(f"Connecting to Groq model '{config.GROQ_MODEL}'...")
            app.state.engine = Engine()
        print(f"Speech service ready on port {config.PORT}")
        yield

    app = Starlette(
        lifespan=lifespan,
        routes=[Route("/health", health), WebSocketRoute("/ws", stt_socket),
                Mount("/", StaticFiles(directory=STATIC, html=True))],
        middleware=[
            Middleware(TrustedHostMiddleware, allowed_hosts=list(config.ALLOWED_HOSTS)),
            Middleware(CORSMiddleware, allow_origins=list(config.ALLOWED_ORIGINS),
                       allow_methods=["GET"], allow_headers=[]),
        ],
    )
    app.state.connection_limiter = ConnectionLimiter()
    if engine is not None:
        app.state.engine = engine
    return app


app = create_app()
