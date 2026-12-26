"""All settings. Override any of them with environment variables."""
import os

SAMPLE_RATE = 16_000
PORT = int(os.getenv("PORT", os.getenv("STT_PORT", "8001")))
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "whisper-large-v3-turbo")

# Set STT_PROMPT="" to disable.
TRANSCRIPTION_PROMPT = os.getenv(
    "STT_PROMPT",
    "Transcribe exactly what is spoken. Keep Nepali in Devanagari and English "
    "words in Latin script. Do not translate or add commentary.",
)

ALLOWED_ORIGINS = {
    f"http://localhost:{PORT}",
    f"http://127.0.0.1:{PORT}",
    *filter(None, os.getenv("STT_ALLOWED_ORIGINS", "").split(",")),
}
ALLOWED_HOSTS = {
    "localhost",
    "127.0.0.1",
    *filter(None, os.getenv("STT_ALLOWED_HOSTS", "").split(",")),
}
MAX_ACTIVE_CONNECTIONS = 12
MAX_CONNECTIONS_PER_IP = 2
MAX_CONNECTIONS_PER_HOUR = 8
MAX_AUDIO_SECONDS_PER_SESSION = 300
