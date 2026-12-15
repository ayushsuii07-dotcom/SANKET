import { useState } from "react";
import Captions from "./Captions";
import { applySettings, getSettings, say } from "./settings";

function useStored<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? initial; } catch { return initial; }
  });
  return [value, (v: T) => { set(v); try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* not saved */ } }] as const;
}

export function Conversation() {
  const [log, setLog] = useState<{ who: string; text: string }[]>([]);
  const [drafts, setDrafts] = useState(["", ""]);
  const [captions, setCaptions] = useState(false);
  const add = (who: string, text: string) => text.trim() && setLog(l => [...l, { who, text: text.trim() }]);
  return (<>
    <h1>Conversation</h1>
    <ol className="log" aria-live="polite">{log.map((m, i) => <li key={i}><strong>{m.who}:</strong> {m.text}</li>)}</ol>
    {!log.length && <p>Type below to begin. Nothing here is saved.</p>}
    <div className="grid">{["Person 1", "Person 2"].map((who, i) => <section key={who}>
      <label htmlFor={who}>{who}</label>
      <input id={who} value={drafts[i]} onChange={e => setDrafts(drafts.map((d, j) => i === j ? e.target.value : d))}
        onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { add(who, drafts[i]); setDrafts(drafts.map((d, j) => i === j ? "" : d)); } }} />
      <button className="btn primary" onClick={() => { add(who, drafts[i]); setDrafts(drafts.map((d, j) => i === j ? "" : d)); }}>Send</button>
      {["Yes", "No", "Please repeat."].map(q => <button key={q} className="btn" onClick={() => add(who, q)}>{q}</button>)}
    </section>)}</div>
    <button className="btn" disabled={!log.length} onClick={() => setLog([])}>Clear conversation</button>
    <button className="btn" aria-expanded={captions} onClick={() => setCaptions(!captions)}>{captions ? "Close captions" : "Open captions"}</button>
    {captions && <Captions onSend={t => add("Captions", t)} />}
  </>);
}

export function Emergency() {
  const [own, setOwn] = useStored<string[]>("sanket.emergency", []);
  const [draft, setDraft] = useState("");
  const [shown, setShown] = useState("");
  return (<>
    <h1>Emergency board</h1>
    <p><strong>SANKET does not call or message anyone.</strong> Show the screen to a person nearby.</p>
    <p className="big" role="status">{shown}</p>
    <div className="grid">{["I need help.", "Please contact my family.", "I cannot speak. Please read my screen.", ...own].map((t, i) =>
      <button key={i} className="tile" onClick={() => { setShown(t); say(t); }}>{t}</button>)}</div>
    <label htmlFor="own">Add your own message</label>
    <input id="own" value={draft} onChange={e => setDraft(e.target.value)} />
    <button className="btn primary" disabled={!draft.trim()} onClick={() => { setOwn([...own, draft.trim()]); setDraft(""); }}>Save message</button>
    <button className="btn" disabled={!own.length} onClick={() => setOwn(own.slice(0, -1))}>Remove last saved message</button>
  </>);
}

// Replace with lessons reviewed by NSL users. These are about sign languages in general, not NSL vocabulary.
const lessons = [
  { title: "Sign languages are languages", body: "They have their own grammar.", q: "Is a sign language only hand shapes?", options: ["Yes", "No"], answer: "No" },
  { title: "The face matters", body: "Facial expression and body movement can carry meaning.", q: "Can facial expression change meaning?", options: ["Yes", "No"], answer: "Yes" },
];

export function Learn() {
  const [done, setDone] = useStored<string[]>("sanket.progress", []);
  const [result, setResult] = useState<Record<string, string>>({});
  return (<>
    <h1>Learn</h1>
    <p><strong>Placeholder lessons.</strong> No Nepali Sign Language signs are taught yet. Completed: {done.length} of {lessons.length}.</p>
    {lessons.map(l => <section key={l.title}>
      <h2>{l.title}</h2><p>{l.body}</p><p>{l.q}</p>
      {l.options.map(o => <button key={o} className="btn" onClick={() => {
        setResult({ ...result, [l.title]: o === l.answer ? "Correct." : "Not quite. Try again." });
        if (o === l.answer && !done.includes(l.title)) setDone([...done, l.title]);
      }}>{o}</button>)}
      <p role="status">{result[l.title]}</p>
    </section>)}
  </>);
}

export function SettingsPage() {
  const [s, set] = useState(getSettings);
  const [note, setNote] = useState("");
  const change = (next: typeof s) => { set(next); applySettings(next); };
  return (<>
    <h1>Settings</h1>
    <label>Text size: {s.size}%<input type="range" min="90" max="150" step="10" value={s.size} onChange={e => change({ ...s, size: +e.target.value })} /></label>
    <label>Speech speed: {s.rate}<input type="range" min="0.6" max="1.4" step="0.2" value={s.rate} onChange={e => change({ ...s, rate: +e.target.value })} /></label>
    <label><input type="checkbox" className="check" checked={s.dark} onChange={e => change({ ...s, dark: e.target.checked })} /> Dark theme</label>
    <p><button className="btn" onClick={() => setNote("confirm")}>Delete all saved data</button></p>
    {note === "confirm" && <p>Delete your phrases, messages, progress and settings?
      <button className="btn primary" onClick={() => {
        Object.keys(localStorage).filter(k => k.startsWith("sanket.")).forEach(k => localStorage.removeItem(k));
        const fresh = getSettings(); set(fresh); document.documentElement.removeAttribute("style"); document.documentElement.dataset.theme = "light"; setNote("Deleted.");
      }}>Yes, delete</button><button className="btn" onClick={() => setNote("")}>Keep it</button></p>}
    <p role="status">{note === "Deleted." && note}</p>
  </>);
}
