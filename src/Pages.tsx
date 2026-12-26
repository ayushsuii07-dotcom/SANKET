import { useState } from "react";
import { Link } from "react-router-dom";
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
  const sendMessage = (who: string, value: string, draftIndex?: number) => {
    const text = value.trim();
    if (!text) return;
    setLog(current => [...current, { who, text }]);
    if (draftIndex !== undefined) {
      setDrafts(current => current.map((draft, index) => index === draftIndex ? "" : draft));
    }
  };
  return (<>
    <div className="page-intro">
      <p className="eyebrow">Take turns</p>
      <h1>Conversation</h1>
      <p className="lead">A shared space for two people to type and read messages at their own pace.</p>
    </div>

    <section className="conversation-panel" aria-label="Shared conversation">
      <div className="conversation-panel-header">
        <div>
          <span className="section-kicker">Message board</span>
          <p className="conversation-count" role="status">{log.length} {log.length === 1 ? "message" : "messages"}</p>
        </div>
        <button className="btn" disabled={!log.length} onClick={() => setLog([])}>Clear messages</button>
      </div>
      {log.length
        ? <ol className="conversation-log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions">
          {log.map((message, index) => (
            <li className={`message-card ${message.who === "Person 1" ? "speaker-one" : message.who === "Person 2" ? "speaker-two" : "speaker-captions"}`} key={`${message.who}-${index}`}>
              <span className="message-speaker">{message.who}</span>
              <p>{message.text}</p>
            </li>
          ))}
        </ol>
        : <div className="conversation-empty">
          <span className="empty-icon" aria-hidden="true">Aa</span>
          <h2>Start the conversation</h2>
          <p>Choose a person below, type a message, then press Enter or Send.</p>
          <small>Messages stay on this screen and are cleared when you leave.</small>
        </div>}
    </section>

    <section className="speaker-grid" aria-label="Message controls">
      {["Person 1", "Person 2"].map((who, index) => (
        <form className={`speaker-card ${index === 0 ? "speaker-one" : "speaker-two"}`} key={who}
          onSubmit={event => { event.preventDefault(); sendMessage(who, drafts[index], index); }}>
          <div className="speaker-card-heading">
            <span className="speaker-avatar" aria-hidden="true">{index + 1}</span>
            <div><h2>{who}</h2><p>Write a message to show</p></div>
          </div>
          <label htmlFor={`message-${index}`}>Your message</label>
          <input id={`message-${index}`} value={drafts[index]}
            onChange={event => setDrafts(current => current.map((draft, draftIndex) => draftIndex === index ? event.target.value : draft))}
            placeholder="Type here…" autoComplete="off" />
          <p className="input-hint">Press Enter to send</p>
          <div className="quick-replies" aria-label={`${who} quick replies`}>
            {["Yes", "No", "Please repeat."].map(reply => (
              <button type="button" key={reply} className="quick-reply"
                onClick={() => sendMessage(who, reply)}>{reply}</button>
            ))}
          </div>
          <button className="btn primary send-button" type="submit" disabled={!drafts[index].trim()}>Send message</button>
        </form>
      ))}
    </section>

    <section className="captions-inline">
      <div><h2>Need spoken words?</h2><p>Open live captions and add a transcript to this conversation.</p></div>
      <button className="btn" aria-expanded={captions} onClick={() => setCaptions(current => !current)}>
        {captions ? "Close live captions" : "Open live captions"}
      </button>
    </section>
    {captions && <div className="captions-inline-panel"><Captions embedded onSend={text => sendMessage("Live captions", text)} /></div>}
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

const lessons = [
  {
    title: "Sign languages are languages",
    body: "They have their own vocabulary and grammar. They are not simply signed versions of spoken languages.",
    question: "Is a sign language only hand shapes?",
    options: ["Yes", "No"],
    answer: "No",
    takeaway: "Hand shape is one part of signing; movement, location, orientation, and expression may also matter.",
  },
  {
    title: "The face matters",
    body: "Facial expression and body movement can carry meaning in sign languages.",
    question: "Can facial expression change meaning?",
    options: ["Yes", "No"],
    answer: "Yes",
    takeaway: "Meaning can use more than the hands, so a hand-shape-only recognizer misses important information.",
  },
  {
    title: "Languages vary by community",
    body: "There is no single sign language shared by every signing community around the world.",
    question: "Do all signing communities use the same sign language?",
    options: ["Yes", "No"],
    answer: "No",
    takeaway: "Sign languages belong to their communities and can differ from one another.",
  },
  {
    title: "Learn from signing communities",
    body: "When learning vocabulary, identify the sign language and learn from fluent signers or trusted resources from that community.",
    question: "Where should you verify a sign's meaning?",
    options: ["A fluent signer or trusted community resource", "A pose-matching camera demo"],
    answer: "A fluent signer or trusted community resource",
    takeaway: "The camera activity is for practicing your own static poses; it does not verify a sign's meaning.",
  },
];

export function Learn() {
  const [done, setDone] = useStored<string[]>("sanket.progress", []);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  return (<>
    <div className="page-intro">
      <p className="eyebrow">Learn together</p>
      <h1>Sign language basics</h1>
      <p className="lead">A few short introductions to sign languages and communication.</p>
    </div>

    <aside className="learning-note">
      <span className="note-mark" aria-hidden="true">i</span>
      <p><strong>About these lessons</strong><br />These are general introductions, not Nepali Sign Language instruction or a substitute for learning with signing communities.</p>
    </aside>

    <section className="learning-progress" aria-labelledby="learning-progress-title">
      <div className="progress-copy">
        <div><span className="section-kicker">Your progress</span><h2 id="learning-progress-title">{done.length} of {lessons.length} lessons complete</h2></div>
        <span className="progress-count">{Math.round(done.length / lessons.length * 100)}%</span>
      </div>
      <progress aria-label="Learning progress" max={lessons.length} value={Math.min(done.length, lessons.length)} />
    </section>

    <div className="lesson-grid">
      {lessons.map((lesson, index) => {
        const completed = done.includes(lesson.title);
        const selected = answers[lesson.title];
        return <article className={`lesson-card ${completed ? "is-complete" : ""}`} key={lesson.title}>
          <div className="lesson-card-header">
            <span className="lesson-number">LESSON {String(index + 1).padStart(2, "0")}</span>
            {completed && <span className="completion-badge">Completed</span>}
          </div>
          <h2>{lesson.title}</h2>
          <p>{lesson.body}</p>
          <fieldset className="lesson-question">
            <legend>{lesson.question}</legend>
            <div className="answer-options">
              {lesson.options.map(option => (
                <button type="button" key={option} className={`answer-option ${selected === option ? "is-selected" : ""}`}
                  aria-pressed={selected === option} disabled={completed}
                  onClick={() => {
                    setAnswers(current => ({ ...current, [lesson.title]: option }));
                    if (option === lesson.answer && !completed) setDone([...done, lesson.title]);
                  }}>{option}</button>
              ))}
            </div>
          </fieldset>
          <p className={`lesson-feedback ${completed ? "feedback-correct" : selected ? "feedback-try-again" : ""}`} role="status">
            {completed
              ? lesson.takeaway
              : selected
                ? "Not quite yet. Choose another answer and try again."
                : "Choose an answer to check your understanding."}
          </p>
        </article>;
      })}
    </div>

    <section className="learning-practice" aria-labelledby="learning-practice-title">
      <div>
        <p className="eyebrow">Put it into practice</p>
        <h2 id="learning-practice-title">Try a pose with the live camera</h2>
        <p>Start the camera, choose a name for one still hand pose, and capture it five times. Save it, then hold the pose in view to see whether SANKET matches it.</p>
        <p className="learning-practice-limit"><strong>Practice aid only:</strong> it matches poses you enroll yourself. It does not recognize a vocabulary, translate signs, or assess whether a pose is correct.</p>
      </div>
      <Link className="btn primary" to="/sign?practice=Practice%20pose">Open live sign recognizer</Link>
    </section>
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
