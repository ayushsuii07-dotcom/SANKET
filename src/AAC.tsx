import { useEffect, useState } from "react";

type Phrase = { id: string; category: string; text: string };
type PhraseLanguage = "en" | "ne";
type PhrasePair = { en: string; ne: string };
const defaults: Record<string, PhrasePair[]> = {
  "Daily needs": [
    { en: "I need water.", ne: "मलाई पानी चाहिन्छ।" },
    { en: "I am hungry.", ne: "मलाई भोक लागेको छ।" },
    { en: "Where is the toilet?", ne: "शौचालय कहाँ छ?" },
    { en: "Please wait.", ne: "कृपया पर्खनुहोस्।" },
  ],
  Feelings: [
    { en: "I am happy.", ne: "म खुसी छु।" },
    { en: "I am tired.", ne: "मलाई थकाइ लागेको छ।" },
    { en: "I am upset.", ne: "मलाई दुःख लागेको छ।" },
    { en: "I am okay.", ne: "म ठीक छु।" },
  ],
  Health: [
    { en: "I am in pain.", ne: "मलाई दुखेको छ।" },
    { en: "I need my medicine.", ne: "मलाई मेरो औषधि चाहिन्छ।" },
    { en: "I feel dizzy.", ne: "मलाई चक्कर लागिरहेको छ।" },
  ],
  Travel: [
    { en: "Where is the bus stop?", ne: "बस बिसौनी कहाँ छ?" },
    { en: "How much is the fare?", ne: "भाडा कति हो?" },
  ],
  Education: [
    { en: "Please repeat that.", ne: "कृपया फेरि भन्नुहोस्।" },
    { en: "Please write it down.", ne: "कृपया लेखिदिनुहोस्।" },
    { en: "I have a question.", ne: "मलाई एउटा प्रश्न छ।" },
  ],
  Emergency: [
    { en: "I need help.", ne: "मलाई मद्दत चाहिन्छ।" },
    { en: "Please contact my family.", ne: "कृपया मेरो परिवारलाई सम्पर्क गरिदिनुहोस्।" },
  ],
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
  const [language, setLanguage] = useState<PhraseLanguage>("en");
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
    const voice = language === "ne"
      ? speechSynthesis.getVoices().find(candidate => candidate.lang.toLowerCase().startsWith("ne"))
      : speechSynthesis.getVoices().find(candidate => candidate.lang.toLowerCase().startsWith("en"));
    if (language === "ne" && !voice) {
      setError("No Nepali speech voice is installed in this browser. You can still show the Nepali message, or install a Nepali speech voice in your device settings.");
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = language === "ne" ? "ne-NP" : "en-US";
    if (voice) u.voice = voice;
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
    <div className="phrase-language-control">
      <label htmlFor="phrase-language">Built-in phrase language</label>
      <select id="phrase-language" className="btn" value={language} onChange={e => { setLanguage(e.target.value === "ne" ? "ne" : "en"); setError(""); }}>
        <option value="en">English</option>
        <option value="ne">नेपाली (Nepali)</option>
      </select>
    </div>
    <p className="phrase-language-note">Built-in phrases are available in English and Nepali. Your own phrases stay as you entered them. Nepali speech depends on the voices installed in your browser.</p>
    <div className="tabs" role="group" aria-label="Category">
      {Object.keys(defaults).map(c => <button key={c} className="btn" aria-pressed={c === category}
        onClick={() => { setCategory(c); setEditing(null); setDraft(""); }}>{c}</button>)}
    </div>
    <div className="grid">
      {defaults[category].map(phrase => {
        const selectedText = phrase[language];
        return <button key={phrase.en} className="tile" onClick={() => setSentence([...sentence, selectedText])}>{selectedText}</button>;
      })}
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
