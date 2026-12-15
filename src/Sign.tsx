import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

export default function Sign() {
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef(() => {}), run = useRef(0);
  const [status, setStatus] = useState("Camera off");
  const [on, setOn] = useState(false);
  const stop = () => { run.current++; stopRef.current(); setOn(false); setStatus("Camera off"); };
  useEffect(() => () => { run.current++; stopRef.current(); }, []);

  const start = async () => {
    const id = ++run.current;
    setOn(true); setStatus("Starting…");
    let stream: MediaStream | undefined, model: HandLandmarker | undefined, frame = 0;
    const release = () => { cancelAnimationFrame(frame); stream?.getTracks().forEach(t => t.stop()); model?.close(); model = undefined; };
    stopRef.current = release;
    try {
      const files = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      model = await HandLandmarker.createFromOptions(files, { runningMode: "VIDEO", numHands: 2,
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task" } });
      if (id !== run.current) return release();
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const v = video.current, c = canvas.current;
      if (id !== run.current || !v || !c) return release();
      v.srcObject = stream; await v.play();
      const draw = () => {
        if (id !== run.current || !model) return;
        c.width = v.videoWidth; c.height = v.videoHeight;
        const g = c.getContext("2d")!;
        g.fillStyle = "#f2a900";
        const hands = model.detectForVideo(v, performance.now()).landmarks;
        hands.flat().forEach(p => { g.beginPath(); g.arc(p.x * c.width, p.y * c.height, 5, 0, 7); g.fill(); });
        setStatus(hands.length ? `Camera on. Hands found: ${hands.length}` : "Camera on. No hands found");
        frame = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      release();
      if (id !== run.current) return;
      setOn(false); setStatus("Couldn’t start. Allow camera access and check your internet connection.");
    }
  };

  return (<>
    <h1>Sign practice</h1>
    <p><strong>Hand tracking only. SANKET cannot recognise any signs yet</strong> (supported vocabulary: none). Frames are processed in your browser and not saved. Starting downloads the tracking files from jsDelivr and Google.</p>
    <button className="btn primary" onClick={on ? stop : start}>{on ? "Stop camera" : "Start camera"}</button>
    <p role="status">{status}</p>
    <div className="camera"><video ref={video} muted playsInline /><canvas ref={canvas} aria-hidden="true" /></div>
  </>);
}
