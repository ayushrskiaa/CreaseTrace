import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { createRoot } from "react-dom/client";
import { CameraView } from "./CameraView";
import { Pitch } from "./Pitch";
import { readCameras, sampleBounce, sampleCameras, sampleDuration, samplePairs } from "./geometry";
import type { Camera, Pair, Pixel, Replay, View } from "./geometry";
import "./styles.css";

const views = ["a", "b"] as const;
type Clip = { url: string; duration: number };
type Clips = Record<View, Clip>;
const blankClips = { a: { url: "", duration: 0 }, b: { url: "", duration: 0 } };

function App() {
  const [sample, setSample] = useState(true);
  const [clips, setClips] = useState<Clips>(blankClips);
  const [sync, setSync] = useState({ a: 0, b: 0 });
  const [time, setTime] = useState(sampleBounce);
  const [cameras, setCameras] = useState<Camera[] | null>(sampleCameras);
  const [pairs, setPairs] = useState<Pair[]>(samplePairs);
  const [draft, setDraft] = useState<Partial<Record<View, Pixel>>>({});
  const [bounce, setBounce] = useState<number | null>(sampleBounce);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [savedId, setSavedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<AbortController | null>(null);
  const mediaUrls = useRef({ a: "", b: "" });
  const calibrationRead = useRef(0);
  const duration = sample ? sampleDuration : Math.max(0, Math.min(
    clips.a.duration - sync.a, clips.b.duration - sync.b,
  ));
  const selected = pairs.find((pair) => pair.time === time);
  const active = replay?.points.find((point) => point.time === time);

  function invalidate() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setReplay(null);
    setSavedId("");
    setMessage("");
  }

  function loadMode(nextSample: boolean) {
    calibrationRead.current += 1;
    invalidate();
    setSample(nextSample);
    setCameras(nextSample ? sampleCameras : null);
    setSync({ a: 0, b: 0 });
    setPairs(nextSample ? samplePairs : []);
    setBounce(nextSample ? sampleBounce : null);
    seek(nextSample ? sampleBounce : 0);
  }

  function seek(seconds: number) {
    setTime(seconds);
    setDraft({});
  }

  function resetMarks() {
    invalidate();
    setPairs([]);
    setBounce(null);
    seek(0);
  }

  function upload(view: View, file: File | undefined) {
    if (!file) return;
    URL.revokeObjectURL(mediaUrls.current[view]);
    const url = URL.createObjectURL(file);
    mediaUrls.current[view] = url;
    setClips((previous) => ({ ...previous, [view]: { url, duration: 0 } }));
    setSync((previous) => ({ ...previous, [view]: 0 }));
    resetMarks();
  }

  async function calibration(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const version = ++calibrationRead.current;
    try {
      if (file.size > 4096) throw new Error("Choose a calibration JSON file smaller than 4 KB.");
      const parsed = readCameras(await file.text());
      if (version !== calibrationRead.current) return;
      invalidate();
      setCameras(parsed);
      setMessage("Calibration loaded.");
    } catch (error) {
      if (version === calibrationRead.current) {
        setMessage(error instanceof Error ? error.message : "Couldn’t read that calibration file.");
      }
    }
  }

  function savePair() {
    const a = draft.a ?? selected?.a;
    const b = draft.b ?? selected?.b;
    if (!a || !b) return;
    invalidate();
    setPairs((previous) => [...previous.filter((pair) => pair.time !== time), { time, a, b }]
      .sort((first, second) => first.time - second.time));
    setDraft({});
  }

  async function reconstruct() {
    if (!cameras || pairs.length < 2) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/deliveries/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cameras, observations: pairs, bounce_time: bounce }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail ?? data.non_field_errors?.[0] ?? "Check your calibration and marked frames.");
      }
      setSavedId(data.id);
      setReplay(data as Replay);
      setMessage(`${data.points.length} points reconstructed.`);
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof TypeError || error instanceof SyntaxError
          ? "Couldn’t reach the Django API. Start the backend and try again."
          : (error as Error).message);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  useEffect(() => () => {
    request.current?.abort();
    views.forEach((view) => URL.revokeObjectURL(mediaUrls.current[view]));
  }, []);

  const metrics = replay?.bounce?.position;
  return <>
    <header className="site-header">
      <div className="brand"><span className="brand-mark" aria-hidden="true" />Cricket Replay</div>
      <div className="mode-toggle" aria-label="Recording mode">
        <button aria-pressed={sample} type="button" onClick={() => loadMode(true)}>Sample delivery</button>
        <button aria-pressed={!sample} type="button" onClick={() => loadMode(false)}>Your footage</button>
      </div>
    </header>
    <main>
      <div className="intro">
        <h1>Delivery review</h1>
        <p>{sample ? "Explore a synthetic delivery from two camera angles." : "Align two recordings and mark the ball in matching frames."}</p>
      </div>
      {!sample && <section className="setup" aria-label="Footage setup">
        {views.map((view) => <div key={view} className="setup-field">
          <label>Camera {view.toUpperCase()} clip
            <input type="file" accept="video/*" onChange={(event) => upload(view, event.target.files?.[0])} />
          </label>
          <label>Sync cue (seconds)
            <input type="number" min="0" max={clips[view].duration} step="0.001" value={sync[view]}
              disabled={!clips[view].duration} onChange={(event) => {
                const cue = Math.min(clips[view].duration, Math.max(0, Number(event.target.value)));
                setSync((previous) => ({ ...previous, [view]: cue }));
                resetMarks();
              }} />
          </label>
        </div>)}
        <div className="setup-field"><label>Camera calibration (.json)
          <input type="file" accept=".json,application/json" onChange={calibration} />
        </label><small>{cameras ? "Two projection matrices loaded." : "Provide two calibrated camera projection matrices."}</small></div>
      </section>}
      <div className="workspace">
        <section className="source-panel">
          <div className="section-label"><h2>Source frames</h2><span>{pairs.length} marked pairs</span></div>
          <div className="cameras">
            {views.map((view) => <CameraView key={sample ? view : clips[view].url || view} view={view} sample={sample}
              source={clips[view].url} time={time + sync[view]} marker={draft[view] ?? selected?.[view]}
              onMark={(point) => setDraft((previous) => ({ ...previous, [view]: point }))}
              onDuration={(value) => setClips((previous) => ({ ...previous, [view]: { ...previous[view], duration: value } }))}
            />)}
          </div>
          <div className="timeline">
            <label htmlFor="timeline">Shared timeline</label><output>{time.toFixed(3)} s</output>
            <input id="timeline" type="range" min="0" max={duration || 0.001} step="0.001" value={time}
              disabled={!duration} onChange={(event) => seek(Number(event.target.value))} />
          </div>
          <div className="actions">
            <button type="button" disabled={!(draft.a || draft.b) || !(draft.a ?? selected?.a) || !(draft.b ?? selected?.b)}
              onClick={savePair}>Save marked pair</button>
            <button type="button" disabled={!selected} onClick={() => {
              invalidate();
              setBounce(bounce === time ? null : time);
            }}>{bounce !== null && bounce === time ? "Clear bounce" : "Mark bounce"}</button>
          </div>
          {!!pairs.length && <div className="frame-list" aria-label="Marked frames">
            {pairs.map((pair) => <button key={pair.time} type="button" aria-pressed={pair.time === time}
              onClick={() => seek(pair.time)}>{pair.time.toFixed(3)} s{pair.time === bounce ? " • bounce" : ""}</button>)}
          </div>}
        </section>
        <section className="result-panel">
          <div className="section-label"><h2>3D pitch</h2><span>Drag to orbit</span></div>
          <Pitch points={replay?.points ?? []} bounce={replay?.bounce ?? null} active={active} />
          <div className="metrics">
            <div><span>Line from centre</span><strong>{metrics ? `${Math.abs(metrics[0]).toFixed(2)} m` : "–"}</strong></div>
            <div><span>Length from batting stumps</span><strong>{metrics ? `${(20.12 - metrics[2]).toFixed(2)} m` : "–"}</strong></div>
            <div><span>Frame reprojection error</span><strong>{active ? `${Math.max(...active.reprojection_error_px).toFixed(2)} px` : "–"}</strong></div>
          </div>
          <button className="primary" type="button" onClick={reconstruct} disabled={!cameras || pairs.length < 2 || busy}>
            {busy ? "Reconstructing…" : "Reconstruct delivery"}
          </button>
          {savedId && <a href={`?delivery=${savedId}`}>Open saved replay</a>}
          <p className="status" role="status">{message || "Mark at least two matching frames to reconstruct a delivery."}</p>
        </section>
      </div>
    </main>
  </>;
}

function SavedReplay({ id }: { id: string }) {
  const [replay, setReplay] = useState<Replay | null>(null);
  const [message, setMessage] = useState("Loading delivery...");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/deliveries/${encodeURIComponent(id)}/`, { signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 404 ? "Delivery not found." : "Could not load delivery.");
        setReplay(await response.json());
      } catch (error) {
        if (!controller.signal.aborted) setMessage((error as Error).message);
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);
  return <main><div className="intro"><a href="./">Back to delivery review</a><h1>Saved delivery</h1></div>
    {replay ? <section className="result-panel"><div className="section-label"><h2>3D pitch</h2>
      <span>{replay.points.length} measured points</span></div>
      <Pitch points={replay.points} bounce={replay.bounce} active={undefined} />
    </section> : <p role="status">{message}</p>}
  </main>;
}

const deliveryId = new URLSearchParams(window.location.search).get("delivery");
createRoot(document.getElementById("root")!).render(deliveryId ? <SavedReplay id={deliveryId} /> : <App />);
