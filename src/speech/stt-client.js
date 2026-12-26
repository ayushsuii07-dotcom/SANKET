export class SttClient {
  constructor({ url, onState = () => {}, onMessage = () => {}, onLevel = () => {}, onError = () => {} }) {
    Object.assign(this, { url, onState, onMessage, onLevel, onError });
    this.state = "off";
    this.gen = 0;
    this.language = "auto";
  }

  setState(state) { this.state = state; this.onState(state); }

  send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  async start() {
    if (this.state !== "off") return;
    this.setState("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone needs http://localhost or HTTPS in a modern browser.");
      }
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      await this.connect();
      this.ctx = new AudioContext();
      await this.ctx.audioWorklet.addModule(new URL("./pcm-worklet.js", import.meta.url));
      const node = new AudioWorkletNode(this.ctx, "pcm-worklet");
      node.port.onmessage = ({ data }) => {
        if (this.state !== "listening") return;
        this.onLevel(data.level);
        if (this.ws.readyState === WebSocket.OPEN) this.ws.send(data.pcm);
      };
      const mute = new GainNode(this.ctx, { gain: 0 });
      this.ctx.createMediaStreamSource(this.stream).connect(node).connect(mute).connect(this.ctx.destination);
      this.stream.getAudioTracks()[0].onended = () => {
        this.onError("The microphone was disconnected.");
        this.stop();
      };
      this.send({ type: "clear", gen: this.gen });
      this.send({ type: "language", value: this.language });
      this.setState("listening");
    } catch (err) {
      const messages = {
        NotAllowedError: "Microphone permission was denied. Allow it from the address bar, then press Start.",
        NotFoundError: "No microphone was found.",
        NotReadableError: "The microphone is being used by another program.",
      };
      this.onError(messages[err.name] || err.message);
      this.close();
    }
  }

  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.url);
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error("Timed out waiting for the speech service. It may be starting or unavailable."));
        ws.close();
      }, 30000);
      ws.onmessage = ({ data }) => {
        const msg = JSON.parse(data);
        if (msg.type === "ready") {
          window.clearTimeout(timeout);
          if (!settled) {
            settled = true;
            resolve();
          }
        }
        if (msg.type === "flushed" && this.state === "stopping") return this.close();
        if (msg.type === "transcript" && msg.gen !== this.gen) return;
        this.onMessage(msg);
      };
      ws.onclose = () => {
        window.clearTimeout(timeout);
        if (!settled) {
          settled = true;
          reject(new Error("Cannot reach the speech server. Check that the captions service is running."));
        }
        if (this.ws === ws && ["listening", "paused", "stopping"].includes(this.state)) {
          this.onError("Connection to the speech server was lost.");
          this.close();
        }
      };
    });
  }

  pause() {
    if (this.state !== "listening") return;
    this.stream.getAudioTracks()[0].enabled = false;
    this.setState("paused");
    this.onLevel(0);
    this.send({ type: "flush" });
  }

  resume() {
    if (this.state !== "paused") return;
    this.stream.getAudioTracks()[0].enabled = true;
    this.setState("listening");
  }

  stop() {
    if (!["listening", "paused"].includes(this.state)) return;
    this.releaseMic();
    this.setState("stopping");
    this.send({ type: "flush" });
  }

  clear() { this.gen++; this.send({ type: "clear", gen: this.gen }); }

  setLanguage(value) { this.language = value; this.send({ type: "language", value }); }

  releaseMic() {
    this.stream?.getTracks().forEach(track => track.stop());
    this.ctx?.close();
    this.stream = this.ctx = null;
    this.onLevel(0);
  }

  close() {
    this.releaseMic();
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.setState("off");
  }
}
