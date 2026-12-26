import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { say } from "./settings";
import {
  classifyPoseMatch,
  EXAMPLES_PER_SIGN,
  MAX_SAVED_SIGNS,
  normalizeHandLandmarks,
  parseSavedSigns,
  SIGN_STORAGE_KEY,
  type SavedSign,
} from "./signClassifier";

export default function Sign() {
  const [searchParams] = useSearchParams();
  const practiceName = (searchParams.get("practice") ?? "").trim().slice(0, 40);
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef(() => {}), run = useRef(0);
  const currentPose = useRef<number[] | null>(null);
  const currentHands = useRef(0);
  const savedSigns = useRef<SavedSign[]>([]);
  const stableMatch = useRef({ name: "", since: 0 });
  const announcedMatch = useRef("");
  const voiceEnabledRef = useRef(true);
  const lastMatchAt = useRef(0);
  const [status, setStatus] = useState("Camera off");
  const [on, setOn] = useState(false);
  const [poseAvailable, setPoseAvailable] = useState(false);
  const [recognition, setRecognition] = useState("Start the camera to match saved poses.");
  const [signs, setSigns] = useState<SavedSign[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [signName, setSignName] = useState(practiceName);
  const [examples, setExamples] = useState<number[][]>([]);
  const [enrollmentMessage, setEnrollmentMessage] = useState("");
  const [enrollmentError, setEnrollmentError] = useState("");
  const [matchConfidence, setMatchConfidence] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [recognizedName, setRecognizedName] = useState("");
  const canSpeak = "speechSynthesis" in window;

  useEffect(() => {
    try {
      setSigns(parseSavedSigns(localStorage.getItem(SIGN_STORAGE_KEY)));
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "Could not read saved signs.");
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    savedSigns.current = signs;
  }, [signs]);

  const stop = () => {
    run.current++;
    stopRef.current();
    currentPose.current = null;
    currentHands.current = 0;
    stableMatch.current = { name: "", since: 0 };
    announcedMatch.current = "";
    setRecognizedName("");
    if (canSpeak) speechSynthesis.cancel();
    setOn(false);
    setPoseAvailable(false);
    setStatus("Camera off");
    setRecognition("Start the camera to match saved poses.");
    setMatchConfidence(0);
  };
  useEffect(() => () => {
    run.current++;
    stopRef.current();
    if (canSpeak) speechSynthesis.cancel();
  }, [canSpeak]);

  const captureExample = () => {
    const name = signName.trim();
    if (!name) {
      setEnrollmentError("Enter a name for this pose first.");
      return;
    }
    if (name.length > 40) {
      setEnrollmentError("Sign names must be 40 characters or fewer.");
      return;
    }
    if (signs.some(sign => sign.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setEnrollmentError("That sign name is already saved. Choose a different name.");
      return;
    }
    if (!poseAvailable || !currentPose.current || currentHands.current < 1 || currentHands.current > 2) {
      setEnrollmentError("Show one or two hands clearly in the camera before capturing an example.");
      return;
    }
    if (examples.length >= EXAMPLES_PER_SIGN) {
      setEnrollmentError("You already captured five examples. Save this sign or clear its examples.");
      return;
    }

    const next = [...examples, currentPose.current];
    setExamples(next);
    setEnrollmentError("");
    setEnrollmentMessage(next.length === EXAMPLES_PER_SIGN
      ? "Five examples captured. Save this pose to finish."
      : `${next.length} of ${EXAMPLES_PER_SIGN} examples captured. Keep the same pose and capture again.`);
  };

  const saveSign = () => {
    const name = signName.trim();
    if (!storageReady || storageError) return;
    if (!name || name.length > 40) {
      setEnrollmentError("Enter a sign name up to 40 characters long.");
      return;
    }
    if (examples.length !== EXAMPLES_PER_SIGN) {
      setEnrollmentError(`Capture all ${EXAMPLES_PER_SIGN} examples before saving.`);
      return;
    }
    if (signs.length >= MAX_SAVED_SIGNS) {
      setEnrollmentError(`You can save up to ${MAX_SAVED_SIGNS} poses in this demo.`);
      return;
    }
    if (signs.some(sign => sign.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setEnrollmentError("That sign name is already saved. Choose a different name.");
      return;
    }

    const next = [...signs, { id: crypto.randomUUID(), name, samples: examples }];
    try {
      localStorage.setItem(SIGN_STORAGE_KEY, JSON.stringify(next));
      savedSigns.current = next;
      setSigns(next);
      setSignName("");
      setExamples([]);
      setEnrollmentError("");
      setEnrollmentMessage(`Saved “${name}”. Hold that pose in view to match it.`);
    } catch {
      setEnrollmentError("Could not save this pose in browser storage. Check your browser storage settings.");
    }
  };

  const removeSign = (sign: SavedSign) => {
    if (!window.confirm(`Remove the saved pose “${sign.name}” from this browser?`)) return;
    const next = signs.filter(item => item.id !== sign.id);
    try {
      localStorage.setItem(SIGN_STORAGE_KEY, JSON.stringify(next));
      savedSigns.current = next;
      setSigns(next);
      setEnrollmentMessage(`Removed “${sign.name}”.`);
      setEnrollmentError("");
    } catch {
      setEnrollmentError("Could not update saved signs in browser storage.");
    }
  };

  const clearExamples = () => {
    setExamples([]);
    setEnrollmentMessage("");
    setEnrollmentError("");
  };

  const updateVoiceEnabled = (enabled: boolean) => {
    voiceEnabledRef.current = enabled;
    setVoiceEnabled(enabled);
    if (!enabled && canSpeak) speechSynthesis.cancel();
  };

  const noMatch = (now: number) => {
    stableMatch.current = { name: "", since: 0 };
    setMatchConfidence(0);
    setRecognizedName("");
    setRecognition("No saved pose match.");
    if (now - lastMatchAt.current > 1600) announcedMatch.current = "";
  };

  const enrollmentGuidance = !storageReady
    ? "Loading saved poses…"
    : storageError
      ? "Saved poses could not be loaded; fix the storage issue before enrolling another pose."
      : signs.length >= MAX_SAVED_SIGNS
        ? "You have four saved poses. Remove one before adding another."
        : !signName.trim()
          ? "Enter a name for the pose."
          : !on
            ? "Start the camera to capture examples."
            : !poseAvailable
              ? "No complete hand pose yet. Center one or both hands in the camera view."
              : examples.length < EXAMPLES_PER_SIGN
                ? `Hand detected. Capture ${EXAMPLES_PER_SIGN - examples.length} more example(s).`
                : "All five examples are ready. Save the pose.";

  const start = async () => {
    const id = ++run.current;
    setOn(true);
    setStatus("Starting…");
    setRecognition("Waiting for a hand pose.");
    setMatchConfidence(0);
    let stream: MediaStream | undefined, model: HandLandmarker | undefined, frame = 0;
    const release = () => {
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(track => track.stop());
      model?.close();
      model = undefined;
    };
    stopRef.current = release;
    try {
      const files = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      model = await HandLandmarker.createFromOptions(files, {
        runningMode: "VIDEO",
        numHands: 2,
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        },
      });
      if (id !== run.current) return release();
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const v = video.current, c = canvas.current;
      if (id !== run.current || !v || !c) return release();
      v.srcObject = stream;
      await v.play();
      const draw = () => {
        if (id !== run.current || !model) return;
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        const context = c.getContext("2d");
        if (!context) {
          setStatus("Could not draw the hand-tracking overlay.");
          return;
        }
        context.clearRect(0, 0, c.width, c.height);
        context.fillStyle = "#f2a900";
        const hands = model.detectForVideo(v, performance.now()).landmarks;
        hands.flat().forEach(point => {
          context.beginPath();
          context.arc(point.x * c.width, point.y * c.height, 5, 0, 7);
          context.fill();
        });

        currentHands.current = hands.length;
        currentPose.current = normalizeHandLandmarks(hands);
        setPoseAvailable(currentPose.current !== null);
        setStatus(hands.length === 0
          ? "Camera on. No hands found."
          : `Camera on. ${hands.length === 1 ? "One hand" : "Both hands"} found.`);

        if (hands.length === 0 || !currentPose.current) {
          noMatch(performance.now());
          setMatchConfidence(0);
          setRecognition(hands.length === 0
            ? "No hand in view."
            : "Keep one or both hands clearly in the camera view.");
        } else if (savedSigns.current.length === 0) {
          noMatch(performance.now());
          setMatchConfidence(0);
          setRecognition("No saved poses yet. Add a name and capture five examples.");
        } else {
          const now = performance.now();
          const match = classifyPoseMatch(currentPose.current, savedSigns.current);
          if (!match) {
            noMatch(now);
          } else {
            stableMatch.current = {
              name: match.name,
              since: stableMatch.current.name === match.name ? stableMatch.current.since : now,
            };
            const confidence = match.confidence;
            setMatchConfidence(confidence);
            lastMatchAt.current = now;
            const confirmed = now - stableMatch.current.since >= 800;
            setRecognizedName(confirmed ? match.name : "");
            setRecognition(confirmed
              ? `Recognized pose: ${match.name}`
              : "Checking saved poses…");
            if (confirmed && voiceEnabledRef.current && announcedMatch.current !== match.name) {
              say(match.name);
              announcedMatch.current = match.name;
            }
          }
        }
        frame = requestAnimationFrame(draw);
      };
      draw();
    } catch (error) {
      release();
      if (id !== run.current) return;
      const message = error instanceof Error ? error.message : "Unknown camera setup error.";
      setOn(false);
      setPoseAvailable(false);
      setStatus(`Couldn’t start camera: ${message}`);
    }
  };

  return (<>
    <div className="sign-page">
      <p className="eyebrow">Static pose practice</p>
      <h1>Recognize your own hand poses</h1>
      <p className="lead">Teach SANKET personal one- or two-hand poses, then hold each one still in front of the camera.</p>
      <p className="sign-disclaimer"><strong>Personal static-pose matching, not sign-language translation.</strong> Moving signs, facial expressions, and grammar are not supported. Matching runs in this browser; camera images are not saved.</p>
      <p><Link to="/learn">Back to sign language lessons</Link></p>
      {practiceName && <p className="learning-camera-note">Practice label “{practiceName}” was filled in from the lesson. It is your own label, not a verified sign translation.</p>}

      <div className="sign-workspace">
        <section className="camera-panel" aria-label="Camera and recognition">
          <div className="camera-toolbar">
            <span className={`camera-state ${on ? "is-on" : ""}`}><i aria-hidden="true" /> {on ? "Camera live" : "Camera off"}</span>
            <div className="camera-actions">
              <button className="btn" aria-pressed={voiceEnabled} disabled={!canSpeak}
                onClick={() => updateVoiceEnabled(!voiceEnabled)}>
                {voiceEnabled ? "Voice on" : "Voice off"}
              </button>
              <button className="btn primary" onClick={on ? stop : start}>{on ? "Stop camera" : "Start camera"}</button>
            </div>
          </div>
          <div className="camera">
            <video ref={video} muted playsInline />
            <canvas ref={canvas} aria-hidden="true" />
            {on && <div className="camera-guide" aria-hidden="true"><span /><span /><span /><span /></div>}
          </div>
          <div className={`match-card ${matchConfidence >= 55 ? "match-found" : ""}`} role="status">
            <div>
              <span className="match-label">Pose match</span>
              <strong>{recognition}</strong>
              <small>{status}</small>
              {!canSpeak && <small>Speech output is not available in this browser.</small>}
              {recognizedName && <button className="btn repeat-speech" disabled={!canSpeak}
                onClick={() => say(recognizedName)}>Say “{recognizedName}” again</button>}
            </div>
            {matchConfidence > 0 && <div className="confidence-ring" style={{ "--confidence": `${matchConfidence * 3.6}deg` } as CSSProperties}>
              <span>{matchConfidence}%</span>
            </div>}
          </div>
        </section>

        <section className="enrollment-panel" aria-label="Teach a pose">
          <div className="panel-heading"><p className="eyebrow">1. Teach</p><h2>Save a new gesture</h2></div>
    <p>Give each gesture its own name. Show one or both hands, capture five examples, then save it. Repeat with a different gesture and name.</p>
    <label htmlFor="sign-name">Name for this gesture</label>
    <input
      id="sign-name"
      type="text"
      maxLength={40}
      value={signName}
      disabled={!storageReady || Boolean(storageError) || signs.length >= MAX_SAVED_SIGNS}
      onChange={event => setSignName(event.target.value)}
    />
    <div className="example-progress" role="img" aria-label={`${examples.length} of ${EXAMPLES_PER_SIGN} examples captured`}>
      {Array.from({ length: EXAMPLES_PER_SIGN }, (_, index) => <i key={index} className={index < examples.length ? "captured" : ""} />)}
    </div>
    <p>{examples.length} of {EXAMPLES_PER_SIGN} examples captured for “{signName.trim() || "new gesture"}”.</p>
    <p role="status">{enrollmentGuidance}</p>
    <button className="btn" disabled={!on || !poseAvailable || !storageReady || Boolean(storageError) || signs.length >= MAX_SAVED_SIGNS} onClick={captureExample}>
      Capture example ({examples.length}/{EXAMPLES_PER_SIGN})
    </button>
    <button className="btn primary" disabled={!storageReady || Boolean(storageError) || examples.length !== EXAMPLES_PER_SIGN || signs.length >= MAX_SAVED_SIGNS} onClick={saveSign}>
      Save gesture
    </button>
    <button className="btn" disabled={examples.length === 0} onClick={clearExamples}>Clear examples</button>
    {enrollmentMessage && <p role="status">{enrollmentMessage}</p>}
    {enrollmentError && <p role="alert">{enrollmentError}</p>}
    {storageError && <p role="alert">{storageError}</p>}
        </section>
      </div>

      <section className="saved-poses">
        <div className="panel-heading"><p className="eyebrow">2. Manage</p><h2>Saved poses ({signs.length}/{MAX_SAVED_SIGNS})</h2></div>
        {!storageReady && <p role="status">Loading saved poses…</p>}
        {storageReady && signs.length === 0 && !storageError && <p>No poses saved in this browser yet.</p>}
        <div className="pose-list">
          {signs.map(sign => <div className="pose-chip" key={sign.id}>
            <div><strong>{sign.name}</strong><span>{sign.samples.length} examples</span></div>
            <button className="btn" onClick={() => removeSign(sign)}>Remove</button>
          </div>)}
        </div>
      </section>
    </div>
  </>);
}
