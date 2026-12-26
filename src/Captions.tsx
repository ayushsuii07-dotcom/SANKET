import { useCallback, useEffect, useRef, useState } from "react";
import { SttClient, type SttMessage, type SttState } from "./speech/stt-client.js";

const languageNames: Record<string, string> = { auto: "Detected language", ne: "Nepali", en: "English" };
const serviceUrl = (import.meta.env.VITE_STT_URL
  || (import.meta.env.PROD ? "https://sanket-captions.onrender.com" : "")).replace(/\/+$/, "");
const healthUrl = import.meta.env.DEV ? "/stt/health" : serviceUrl ? `${serviceUrl}/health` : null;
const socketUrl = serviceUrl
  ? `${serviceUrl.replace(/^https:/, "wss:").replace(/^http:/, "ws:")}/ws`
  : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/stt/ws`;

export default function Captions({ onSend, embedded = false }: { onSend?: (t: string) => void; embedded?: boolean }) {
  const [status, setStatus] = useState<SttState>("off");
  const [language, setLanguage] = useState("auto");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");
  const [serviceReady, setServiceReady] = useState<boolean | null>(null);
  const [serviceDetail, setServiceDetail] = useState("");
  const [model, setModel] = useState("");
  const [activity, setActivity] = useState("");
  const client = useRef<SttClient | null>(null);

  const checkService = useCallback(async () => {
    if (!healthUrl) {
      setServiceReady(false);
      setServiceDetail("No speech service URL is configured.");
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(healthUrl, { signal: controller.signal });
      const data: unknown = await response.json().catch(() => null);
      const ready = response.ok && typeof data === "object" && data !== null
        && "status" in data && data.status === "ok";
      if (ready && "model" in data && typeof data.model === "string") setModel(data.model);
      setServiceReady(ready);
      setServiceDetail(ready
        ? ""
        : response.status === 404
          ? "The configured speech service URL is not available (404)."
          : `The speech service returned HTTP ${response.status}.`);
    } catch (error) {
      setServiceReady(false);
      setServiceDetail(error instanceof DOMException && error.name === "AbortError"
        ? "The speech service did not respond within 15 seconds."
        : "The speech service is unreachable or blocked by its network/CORS settings.");
    } finally {
      window.clearTimeout(timeout);
    }
  }, []);

  useEffect(() => {
    if (!healthUrl) {
      setServiceReady(false);
      return;
    }

    void checkService();
    const timer = window.setInterval(() => { void checkService(); }, 10000);
    return () => window.clearInterval(timer);
  }, [checkService]);

  useEffect(() => {
    const speechClient = new SttClient({
      url: socketUrl,
      onState: (next: SttState) => {
        setStatus(next);
        if (next === "off") setPending(0);
      },
      onMessage: (message: SttMessage) => {
        if (message.type === "ready" && typeof message.model === "string") setModel(message.model);
        if (message.type === "error" && typeof message.message === "string") setError(message.message);
        if (message.type === "pending" && typeof message.count === "number") setPending(message.count);
        if (message.type === "vad") {
          setActivity(message.speaking ? "Speech detected" : "Listening for speech");
        }
        if (message.type === "transcript" && typeof message.text === "string") {
          setText(current => `${current}${current && !/\s$/.test(current) ? " " : ""}${message.text}`);
          const transcriptLanguage = typeof message.language === "string"
            ? languageNames[message.language] ?? message.language
            : "Transcribed";
          const duration = typeof message.audio_s === "number" ? `${message.audio_s}s of audio` : "";
          const elapsed = typeof message.took_s === "number" ? `${message.took_s}s processing` : "";
          setActivity([transcriptLanguage, duration, elapsed].filter(Boolean).join(" · "));
        }
      },
      onError: (message: string) => setError(message),
    });
    client.current = speechClient;
    return () => {
      client.current = null;
      speechClient.close();
    };
  }, []);

  const start = async () => {
    setError("");
    setActivity("");
    await client.current?.start();
  };
  const stop = () => client.current?.stop();
  const clear = () => {
    client.current?.clear();
    setText("");
    setActivity("");
    setError("");
  };
  const changeLanguage = (value: string) => {
    setLanguage(value);
    client.current?.setLanguage(value);
  };

  return (<>
    {embedded ? <h2>Live captions</h2> : <h1>Live captions</h1>}
    <p>Speech is sent to the SANKET captions service and Groq for transcription. Audio is not saved by SANKET. Tell people before recording them; captions can be wrong.</p>
    <p role="status">
      <strong>Speech service:</strong>{" "}
      {serviceReady === null ? "Checking…" : serviceReady ? `Ready${model ? ` (${model})` : ""}` : import.meta.env.DEV ? "Not running." : "Not configured."}
      {serviceReady === false && import.meta.env.DEV && <> Start the SANKET AI Lab speech service on port 8001, then{" "}
        <button className="btn" onClick={() => { void checkService(); }}>check again</button>.</>}
      {serviceReady === false && !import.meta.env.DEV && <> {serviceDetail} Check that the Render speech service is running. If its URL differs from the default, set <code>VITE_STT_URL</code> in Vercel.</>}
    </p>
    <label htmlFor="lang">Spoken language </label>
    <select id="lang" className="btn" value={language} disabled={status !== "off"} onChange={e => changeLanguage(e.target.value)}>
      <option value="auto">Detect (English / Nepali)</option><option value="ne">Nepali</option><option value="en">English</option>
    </select>
    <div>
      {status === "off"
        ? <button className="btn primary" disabled={serviceReady !== true} onClick={start}>Start microphone</button>
        : <button className="btn primary" onClick={stop}>Stop microphone</button>}
    </div>
    <p role="status" className={status === "listening" ? "rec" : ""}>
      {status === "listening" ? activity || "● Microphone on"
        : status === "starting" ? "Waiting for microphone permission"
          : status === "paused" ? "Microphone paused"
            : status === "stopping" ? "Finishing last words…"
              : "Microphone off"}
      {pending > 0 && `. ${pending} phrase(s) waiting.`}
    </p>
    {error && <p role="alert">{error}</p>}
    {model && <p>Transcription model: {model}</p>}
    <label htmlFor="transcript">Transcript (you can edit it)</label>
    <textarea id="transcript" rows={8} value={text} onChange={e => setText(e.target.value)} />
    <button className="btn" disabled={!text} onClick={() => navigator.clipboard.writeText(text).catch(() => setError("Couldn’t copy. Select the text and copy it yourself."))}>Copy</button>
    <button className="btn" disabled={!text} onClick={clear}>Clear</button>
    {onSend && <button className="btn primary" disabled={!text} onClick={() => { onSend(text); setText(""); }}>Add to conversation</button>}
  </>);
}
