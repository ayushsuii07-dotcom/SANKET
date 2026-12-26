import { SttClient } from "./stt-client.js";

const $ = (id) => document.getElementById(id);
const labels = {
  off: "Microphone off", starting: "Starting…", listening: "Listening",
  paused: "Paused", stopping: "Finishing last words…",
};
const names = { ne: "Nepali", en: "English" };

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}

const client = new SttClient({
  url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`,
  onError: showError,
  onLevel: (rms) => ($("level").value = Math.min(1, rms * 6)),
  onState(state) {
    $("status").textContent = labels[state];
    $("status").dataset.state = state;
    $("start").disabled = state !== "off";
    $("pause").disabled = !["listening", "paused"].includes(state);
    $("pause").textContent = state === "paused" ? "Resume" : "Pause";
    $("stop").disabled = !["listening", "paused"].includes(state);
    if (state === "off") $("pending").textContent = "";
  },
  onMessage(msg) {
    if (msg.type === "ready") $("model").textContent = `Model: ${msg.model}`;
    if (msg.type === "error") showError(msg.message);
    if (msg.type === "pending") $("pending").textContent = msg.count ? `${msg.count} phrase(s) waiting` : "";
    if (msg.type === "vad" && client.state === "listening") {
      $("status").textContent = msg.speaking ? "Hearing speech" : "Listening";
    }
    if (msg.type === "transcript") {
      const box = $("text");
      const gap = box.value && !/\s$/.test(box.value) ? " " : "";
      // "preserve" keeps your cursor in place while you are editing.
      box.setRangeText(gap + msg.text, box.value.length, box.value.length, "preserve");
      if (document.activeElement !== box) box.scrollTop = box.scrollHeight;
      const sure = msg.probability == null ? "" : ` (${Math.round(msg.probability * 100)}% language match)`;
      $("meta").textContent =
        `${names[msg.language]}${sure} · ${msg.audio_s}s of audio processed in ${msg.took_s}s`;
    }
  },
});

$("start").onclick = () => { showError(""); client.start(); };
$("pause").onclick = () => (client.state === "paused" ? client.resume() : client.pause());
$("stop").onclick = () => client.stop();
$("clear").onclick = () => { client.clear(); $("text").value = ""; $("meta").textContent = ""; showError(""); };
$("language").onchange = (e) => client.setLanguage(e.target.value);
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("text").value);
    $("copy").textContent = "Copied";
    setTimeout(() => ($("copy").textContent = "Copy text"), 1500);
  } catch {
    showError("Could not copy. Select the text and press Ctrl+C.");
  }
};
