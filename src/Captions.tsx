import { useCallback, useEffect, useRef, useState } from "react";
import { toWav, isSilent } from "./wav";

const RATE = 16000, CHUNK = RATE * 6;
const worklet = `registerProcessor("tap", class extends AudioWorkletProcessor {
  process(inputs) { if (inputs[0][0]) this.port.postMessage(inputs[0][0].slice()); return true; }
});`;

export default function Captions({ onSend }: { onSend?: (t: string) => void }) {
  const [status, setStatus] = useState<"off" | "starting" | "on">("off");
  const [language, setLanguage] = useState("ne");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");
  const [serviceReady, setServiceReady] = useState<boolean | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const run = useRef(0);
  const queue = useRef(Promise.resolve());

  const checkService = useCallback(async () => {
    if (!import.meta.env.DEV) {
      setServiceReady(false);
      return false;
    }

    try {
      const response = await fetch("/whisper/health");
      const data: unknown = await response.json();
      const ready = response.ok && typeof data === "object" && data !== null
        && "status" in data && data.status === "ok";
      setServiceReady(ready);
      return ready;
    } catch {
      setServiceReady(false);
      return false;
    }
  }, []);

  useEffect(() => () => { run.current++; stopRef.current(); }, []);
  useEffect(() => {
    if (!import.meta.env.DEV) {
      setServiceReady(false);
      return;
    }
    void checkService();
    const timer = window.setInterval(() => { void checkService(); }, 10000);
    return () => window.clearInterval(timer);
  }, [checkService]);

  const send = (parts: Float32Array[], lang: string) => {
    if (isSilent(parts)) return;
    const body = new FormData();
    body.append("file", toWav(parts, RATE), "chunk.wav");
    body.append("language", lang);
    body.append("response_format", "json");
    setPending(n => n + 1);
    queue.current = queue.current.then(async () => {
      try {
        const res = await fetch("/whisper/inference", { method: "POST", body });
        const data = await res.json();
        if (!res.ok || typeof data.text !== "string") throw new Error();
        if (data.text.trim()) setText(t => (t + " " + data.text.trim()).trim());
        setError("");
      } catch {
        setError("Audio was captured, but the local captions service could not transcribe it. Start whisper-server on port 8080 and check its terminal for errors.");
      } finally { setPending(n => n - 1); }
    });
  };

  const start = async () => {
    const id = ++run.current;
    setStatus("starting"); setError("");
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    const release = () => { stream?.getTracks().forEach(t => t.stop()); void context?.close(); };
    try {
      if (!await checkService()) {
        setStatus("off");
        setError(import.meta.env.DEV
          ? "Local captions service is unavailable. Start whisper-server on port 8080, then try again."
          : "Live captions are not configured for this deployment. A transcription backend is required.");
        return;
      }

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access requires a secure browser connection. Open SANKET on localhost or HTTPS.");
      }

      context = new AudioContext({ sampleRate: RATE });
      await context.resume();
      if (id !== run.current) return release();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (id !== run.current) return release();
      if (context.state !== "running") throw new Error("The browser could not start audio processing. Try clicking Start microphone again.");

      const url = URL.createObjectURL(new Blob([worklet], { type: "text/javascript" }));
      try { await context.audioWorklet.addModule(url); }
      finally { URL.revokeObjectURL(url); }
      if (id !== run.current) return release();
      let parts: Float32Array[] = [], length = 0;
      const node = new AudioWorkletNode(context, "tap");
      node.port.onmessage = e => {
        parts.push(e.data); length += e.data.length;
        if (length >= CHUNK) { send(parts, language); parts = []; length = 0; }
      };
      context.createMediaStreamSource(stream).connect(node);
      node.connect(context.destination);
      stopRef.current = () => {
        node.port.onmessage = null; release();
        if (length) send(parts, language);
        parts = []; length = 0; stopRef.current = () => {};
      };
      setStatus("on");
    } catch (e) {
      release();
      if (id !== run.current) return;
      setStatus("off");
      const errorName = e instanceof Error ? e.name : "";
      const message = e instanceof Error ? e.message : "";
      setError(message || (errorName === "NotAllowedError" || errorName === "SecurityError"
        ? "Microphone access was blocked. Allow it for this site in your browser’s address-bar or site settings, then try again."
        : errorName === "NotFoundError"
          ? "No microphone was found. Connect a microphone, then try again."
          : errorName === "NotReadableError"
            ? "The microphone is busy or unavailable. Close other apps using it, then try again."
            : "Couldn’t start the microphone. Check browser permissions and that a microphone is connected."));
    }
  };
  const stop = () => { run.current++; stopRef.current(); setStatus("off"); };

  return (<>
    <h1>Live captions</h1>
    <p>{import.meta.env.DEV
      ? "Audio is sent in short pieces to the Whisper program on this computer and is not saved by SANKET. Captions can be wrong. Tell people before you record them."
      : "Live captions are not available on this deployment because no transcription backend is configured."}</p>
    <p role="status">
      <strong>{import.meta.env.DEV ? "Local captions service:" : "Live captions:"}</strong>{" "}
      {serviceReady === null ? "Checking…" : serviceReady ? "Ready" : import.meta.env.DEV ? "Not running." : "Not configured."}
      {serviceReady === false && import.meta.env.DEV && <> Start whisper-server on port 8080, then{" "}
        <button className="btn" onClick={() => { void checkService(); }}>check again</button>.</>}
    </p>
    <label htmlFor="lang">Spoken language </label>
    <select id="lang" className="btn" value={language} disabled={status !== "off"} onChange={e => setLanguage(e.target.value)}>
      <option value="ne">Nepali</option><option value="en">English</option><option value="auto">Detect</option>
    </select>
    <div>
      {status === "off"
        ? <button className="btn primary" disabled={serviceReady !== true} onClick={start}>Start microphone</button>
        : <button className="btn primary" onClick={stop}>Stop microphone</button>}
    </div>
    <p role="status" className={status === "on" ? "rec" : ""}>
      {status === "on" ? "● Microphone on" : status === "starting" ? "Waiting for microphone permission" : "Microphone off"}
      {pending > 0 && ". Writing captions…"}
    </p>
    {error && <p role="alert">{error}</p>}
    <label htmlFor="transcript">Transcript (you can edit it)</label>
    <textarea id="transcript" rows={8} value={text} onChange={e => setText(e.target.value)} />
    <button className="btn" disabled={!text} onClick={() => navigator.clipboard.writeText(text).catch(() => setError("Couldn’t copy. Select the text and copy it yourself."))}>Copy</button>
    <button className="btn" disabled={!text} onClick={() => setText("")}>Clear</button>
    {onSend && <button className="btn primary" disabled={!text} onClick={() => { onSend(text); setText(""); }}>Add to conversation</button>}
  </>);
}
