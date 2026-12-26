import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router-dom";
import AAC from "./AAC";
import Captions from "./Captions";
import Sign from "./Sign";
import { Conversation, Emergency, Learn, SettingsPage } from "./Pages";
import { applySettings, getSettings } from "./settings";
import "./style.css";

applySettings(getSettings());

function InteractiveBackground() {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = scene.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const move = (event: PointerEvent) => {
      const x = event.clientX / window.innerWidth;
      const y = event.clientY / window.innerHeight;
      element.style.setProperty("--cursor-x", `${x * 100}%`);
      element.style.setProperty("--cursor-y", `${y * 100}%`);
    };

    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  return (
    <div ref={scene} className="interactive-background" aria-hidden="true" />
  );
}

const pages = [
  { path: "conversation", name: "Conversation", el: <Conversation /> },
  { path: "captions", name: "Live captions", el: <Captions /> },
  { path: "sign", name: "Sign practice", el: <Sign /> },
  { path: "learn", name: "Learn", el: <Learn /> },
  { path: "emergency", name: "Emergency board", el: <Emergency /> },
  { path: "settings", name: "Settings", el: <SettingsPage /> },
];

const Home = () => (
  <>
    <section className="hero hero-layout">
      <div className="hero-copy">
        <p className="eyebrow">Communication, your way</p>
        <h1>Everyone deserves to be understood.</h1>
        <p className="lead">Use quick phrases, typed messages, or live captions. Choose what feels right for you.</p>
        <div className="hero-actions">
          <Link className="btn primary" to="/aac">Open communication board</Link>
          <Link className="btn" to="/dashboard">Explore all tools</Link>
        </div>
        <p className="hero-note">Clear, simple tools for everyday conversations.</p>
      </div>
      <aside className="communication-preview" aria-label="Examples of captions and quick phrases">
        <div className="preview-caption">
          <div className="preview-heading">
            <span className="preview-icon" aria-hidden="true">CC</span>
            <span>CAPTION PREVIEW</span>
          </div>
          <p>“Could you repeat that, please?”</p>
          <div className="preview-caption-lines" aria-hidden="true"><i /><i /><i /></div>
        </div>
        <div className="preview-phrases">
          <div className="preview-heading">
            <span className="preview-icon phrases-icon" aria-hidden="true">Aa</span>
            <span>QUICK PHRASES</span>
          </div>
          <div className="preview-choices" aria-hidden="true">
            <span>Yes</span><span>No</span><span className="choice-help">Help</span>
          </div>
          <p className="preview-message"><span aria-hidden="true">✓</span> I need a moment.</p>
        </div>
        <span className="preview-sticker">Your words, your way</span>
      </aside>
    </section>
    <section className="home-cards" aria-label="What you can do">
      <Link className="feature-card" to="/aac">
        <span className="feature-icon phrases-icon" aria-hidden="true">Aa</span>
        <h2>Build a message</h2>
        <p>Build a message from everyday phrases or add words that are yours.</p>
        <span className="feature-arrow" aria-hidden="true">→</span>
      </Link>
      <Link className="feature-card" to="/captions">
        <span className="feature-icon captions-icon" aria-hidden="true">CC</span>
        <h2>Follow with captions</h2>
        <p>Turn spoken English or Nepali into editable captions.</p>
        <span className="feature-arrow" aria-hidden="true">→</span>
      </Link>
      <Link className="feature-card" to="/settings">
        <span className="feature-icon comfort-icon" aria-hidden="true">Aa</span>
        <h2>Make it comfortable</h2>
        <p>Adjust text size, speech speed, and theme in settings.</p>
        <span className="feature-arrow" aria-hidden="true">→</span>
      </Link>
    </section>
  </>
);

const dashboardGroups = [
  {
    title: "Communicate",
    description: "Choose a way to share what you need.",
    tools: [
      { to: "/aac", name: "Communication board", icon: "AAC", description: "Build, speak, and show a message.", tone: "mint" },
      { to: "/conversation", name: "Conversation", icon: "CHAT", description: "Take turns with a shared message board.", tone: "blue" },
      { to: "/captions", name: "Live captions", icon: "CC", description: "Turn spoken words into editable text.", tone: "gold" },
      { to: "/emergency", name: "Emergency board", icon: "SOS", description: "Show a clear message to someone nearby.", tone: "rose" },
    ],
  },
  {
    title: "Practice & personalize",
    description: "Explore sign recognition, learn, and make the app comfortable for you.",
    tools: [
      { to: "/sign", name: "Sign practice", icon: "SIGN", description: "Practice saved hand gestures with your camera.", tone: "blue" },
      { to: "/learn", name: "Learn", icon: "LEARN", description: "Explore short introductions to sign languages.", tone: "mint" },
      { to: "/settings", name: "Settings", icon: "Aa", description: "Adjust text size, speech speed, and theme.", tone: "gold" },
    ],
  },
];

const Dashboard = () => (
  <div className="dashboard-page">
    <div className="dashboard-heading">
      <p className="eyebrow">SANKET toolkit</p>
      <h1>Choose a tool</h1>
      <p className="dashboard-intro">Pick the tool that fits this moment. You can change display preferences any time in Settings.</p>
    </div>
    {dashboardGroups.map((group, groupIndex) => (
      <section className="tool-group" key={group.title} aria-labelledby={`tool-group-${groupIndex}`}>
        <div className="tool-group-heading">
          <div><h2 id={`tool-group-${groupIndex}`}>{group.title}</h2><p>{group.description}</p></div>
        </div>
        <div className={`tool-grid ${groupIndex === 0 ? "tool-grid-communicate" : "tool-grid-practice"}`}>
          {group.tools.map(tool => (
            <Link className={`tool-card tool-${tool.tone}`} key={tool.to} to={tool.to}>
              <span className="tool-icon" aria-hidden="true">{tool.icon}</span>
              <h3>{tool.name}</h3>
              <p>{tool.description}</p>
              <span className="tool-card-action">Open <span aria-hidden="true">→</span></span>
            </Link>
          ))}
        </div>
      </section>
    ))}
  </div>
);

const About = () => (<>
  <h1>About and privacy</h1>
  <p>Accessibility: keyboard controls, visible focus, adjustable text size and dark theme. It has not yet been tested with screen readers or with deaf or non-speaking users.</p>
  <p>SANKET does not replace a qualified interpreter or emergency service, and it cannot contact anyone for you.</p>
  <p>Phrases and saved sign-pose landmarks stay in this browser. SANKET has no user accounts. Some browser voices are online services, so spoken text may leave your device. Live-caption audio is sent to the hosted SANKET speech service and Groq for transcription; SANKET does not write audio to disk. Tell people before recording them. Sign-pose matching runs in your browser and does not send camera images. The font loads from Google Fonts.</p>
</>);

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <InteractiveBackground />
    <a className="skip" href="#main">Skip to content</a>
    <header><Link to="/" className="logo" aria-label="SANKET home">SANKET</Link>
      <nav aria-label="Main">
        <NavLink to="/dashboard">Tools</NavLink><NavLink to="/aac">AAC board</NavLink><NavLink to="/about">About</NavLink>
      </nav>
    </header>
    <main id="main">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/aac" element={<AAC />} />
        <Route path="/about" element={<About />} />
        {pages.map(p => <Route key={p.path} path={"/" + p.path} element={p.el} />)}
        <Route path="*" element={<h1>Page not found</h1>} />
      </Routes>
    </main>
  </BrowserRouter>
);
