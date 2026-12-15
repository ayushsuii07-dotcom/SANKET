export type Settings = { size: number; dark: boolean; rate: number };
export function getSettings(): Settings {
  const base = { size: 100, dark: false, rate: 1 };
  try { return { ...base, ...JSON.parse(localStorage.getItem("sanket.settings") ?? "{}") }; } catch { return base; }
}
export function applySettings(s: Settings) {
  document.documentElement.style.fontSize = s.size + "%";
  document.documentElement.dataset.theme = s.dark ? "dark" : "light";
  try { localStorage.setItem("sanket.settings", JSON.stringify(s)); } catch { /* applies for this visit only */ }
}
export function say(text: string) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = getSettings().rate;
  speechSynthesis.speak(u);
}
