# Public captions service

The Vercel site is static; this FastAPI service hosts its WebSocket connection.
Deploy the root `render.yaml` as a Render Blueprint. When prompted, enter
`GROQ_API_KEY` in Render's private environment settings. Never put the key in the
repository, browser code, or chat.

After the `sanket-captions` service is healthy, the Vercel app connects to
`https://sanket-captions.onrender.com` by default. If Render assigns a different
URL, set `VITE_STT_URL` to that URL in Vercel and redeploy. The backend allows the
production SANKET origin and `/health` reports readiness without revealing
configuration values.

The public service limits each process to 12 active connections, 2 per client IP,
8 new connections per IP per hour, and 5 minutes of audio per session. Keep it at
one instance so these in-memory limits are shared. They are abuse controls, not a
hard billing cap; also configure a Groq usage limit. The Render free service can
sleep when idle, so the first connection may take time to wake it.

Audio is processed in memory and sent to Groq for transcription. SANKET does not
write captured audio to disk.
