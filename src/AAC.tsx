import { useEffect, useState } from "react";

type Phrase = { id: string; category: string; text: string };
const defaults: Record<string, string[]> = {
  "Daily needs": ["I need water.", "I am hungry.", "Where is the toilet?", "Please wait."],
  Feelings: ["I am happy.", "I am tired.", "I am upset.", "I am okay."],
  Health: ["I am in pain.", "I need my medicine.", "I feel dizzy."],
  Travel: ["Where is the bus stop?", "How much is the fare?"],
  Education: ["Please repeat that.", "Please write it down.", "I have a question."],
  Emergency: ["I need help.", "Please contact my family."],
};
const KEY = "sanket.phrases";

function load(): Phrase[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

export default function AAC() {
  const [category, setCategory] = useState("Daily needs");
  const [custom, setCustom] = useState<Phrase[]>(load);
  const [sentence, setSentence] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const canSpeak = "speechSynthesis" in window;
  const text = sentence.join(" ");

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(custom)); }
    catch { setError("Couldn’t save. Your phrases will be lost when you close this page."); }
  }, [custom]);
  useEffect(() => () => { if (canSpeak) speechSynthesis.cancel(); }, [canSpeak]);

  const speak = () => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onerror = e => { if (e.error !== "canceled" && e.error !== "interrupted") setError("Speech failed. Show the text on screen instead."); };
    setError("");
    speechSynthesis.speak(u);
  };
  const save = () => {
    const value = draft.trim();
    if (!value) return;
    setCustom(editing
      ? custom.map(p => p.id === editing ? { ...p, text: value } : p)
      : [...custom, { id: Date.now().toString(36), category, text: value }]);
    setDraft(""); setEditing(null);
  };

  return (<>
    <h1>AAC board</h1>
    <section className="sentence" aria-label="Your message">
      <p aria-live="polite">{text || "Tap a phrase to start your message."}</p>
      <button className="btn primary" disabled={!text || !canSpeak} onClick={speak}>Speak</button>
      <button className="btn" disabled={!canSpeak} onClick={() => speechSynthesis.cancel()}>Stop</button>
      <button className="btn" disabled={!text} onClick={() => setSentence(sentence.slice(0, -1))}>Undo</button>
      <button className="btn" disabled={!text} onClick={() => setSentence([])}>Clear</button>
    </section>
    {!canSpeak && <p role="status">This browser can’t speak text. You can still show your message.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="tabs" role="group" aria-label="Category">
      {Object.keys(defaults).map(c => <button key={c} className="btn" aria-pressed={c === category}
        onClick={() => { setCategory(c); setEditing(null); setDraft(""); }}>{c}</button>)}
    </div>
    <div className="grid">
      {defaults[category].map(t => <button key={t} className="tile" onClick={() => setSentence([...sentence, t])}>{t}</button>)}
      {custom.filter(p => p.category === category).map(p => <div key={p.id}>
        <button className="tile" onClick={() => setSentence([...sentence, p.text])}>{p.text}</button>
        <button className="btn" aria-label={"Edit " + p.text} onClick={() => { setEditing(p.id); setDraft(p.text); }}>Edit</button>
        <button className="btn" aria-label={"Delete " + p.text} onClick={() => {
          setCustom(custom.filter(x => x.id !== p.id));
          if (editing === p.id) { setEditing(null); setDraft(""); }
        }}>Delete</button>
      </div>)}
    </div>
    <label htmlFor="draft">{editing ? "Edit phrase" : "Type your own words"}</label>
    <input id="draft" value={draft} maxLength={200} onChange={e => setDraft(e.target.value)} />
    <button className="btn primary" disabled={!draft.trim()} onClick={save}>{editing ? "Save changes" : "Save phrase"}</button>
    {!editing && <button className="btn" disabled={!draft.trim()} onClick={() => { setSentence([...sentence, draft.trim()]); setDraft(""); }}>Add to message</button>}
    <p><button className="btn" disabled={!custom.length} onClick={e => {
      const b = e.currentTarget;
      if (b.dataset.sure) { setCustom([]); setEditing(null); setDraft(""); delete b.dataset.sure; b.textContent = "Delete all my phrases"; }
      else { b.dataset.sure = "1"; b.textContent = "Tap again to delete all"; }
    }}>Delete all my phrases</button></p>
  </>);
}
