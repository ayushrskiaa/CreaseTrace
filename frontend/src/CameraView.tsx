import { useEffect, useRef, useState } from "react";
import { ballAt, project, sampleCameras, type Pixel, type Position, type View } from "./geometry";

type Props = {
  view: View;
  sample: boolean;
  source: string;
  time: number;
  marker?: Pixel;
  onMark: (point: Pixel) => void;
  onDuration: (seconds: number) => void;
};

function drawSample(canvas: HTMLCanvasElement, view: View, time: number) {
  const ctx = canvas.getContext("2d")!;
  const camera = sampleCameras[view === "a" ? 0 : 1];
  ctx.fillStyle = "#244b40";
  ctx.fillRect(0, 0, 640, 360);
  const path = (points: Position[]) => {
    ctx.beginPath();
    points.forEach((point, i) => {
      const [x, y] = project(camera, point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  };
  ctx.fillStyle = "#a68d6b";
  path([[-1.5, 0, 0], [1.5, 0, 0], [1.5, 0, 20.12], [-1.5, 0, 20.12]]);
  ctx.fill();
  ctx.strokeStyle = "#e9dcc1";
  ctx.lineWidth = 2;
  for (const end of [0, 20.12]) {
    const crease = end === 0 ? 1.22 : end - 1.22;
    path([[-1.5, 0, crease], [1.5, 0, crease]]);
    ctx.stroke();
    for (const x of [-0.1, 0, 0.1]) {
      path([[x, 0, end], [x, 0.71, end]]);
      ctx.stroke();
    }
  }
  const [x, y] = project(camera, ballAt(time));
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = "#fff0d1";
  ctx.fill();
}

export function CameraView({ view, sample, source, time, marker, onMark, onDuration }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<Pixel>([640, 360]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (sample && canvas.current) drawSample(canvas.current, view, time);
    const element = video.current;
    if (element && ready && Math.abs(element.currentTime - time) > 0.001) {
      element.currentTime = Math.min(time, element.duration);
    }
  }, [ready, sample, time, view]);

  const label = `Camera ${view.toUpperCase()}`;
  const frameSize: Pixel = sample ? [640, 360] : size;
  return <section className="camera">
    <div className="camera-label"><strong>{label}</strong><span>{time.toFixed(3)} s</span></div>
    <div className="frame" style={{ aspectRatio: frameSize[0] / frameSize[1] }}>
      {sample
        ? <canvas ref={canvas} width="640" height="360" />
        : source && <video ref={video} src={source} playsInline preload="auto" muted
          onLoadedMetadata={(event) => {
            const element = event.currentTarget;
            if (!element.videoWidth || !element.videoHeight || !Number.isFinite(element.duration)) {
              setFailed(true);
              return;
            }
            setSize([element.videoWidth, element.videoHeight]);
            onDuration(element.duration);
            setReady(true);
          }} onError={() => setFailed(true)} />}
      {(sample || (ready && !failed)) && <button className="mark-area" type="button"
        aria-label={`Mark ball in ${label}`}
        onClick={(event) => {
          if (event.detail === 0 || video.current?.seeking) return;
          const rect = event.currentTarget.getBoundingClientRect();
          onMark([
            (event.clientX - rect.left) / rect.width * frameSize[0],
            (event.clientY - rect.top) / rect.height * frameSize[1],
          ]);
        }}>
        {marker && <span className="crosshair" style={{
          left: `${marker[0] / frameSize[0] * 100}%`, top: `${marker[1] / frameSize[1] * 100}%`,
        }} />}
      </button>}
      {(!sample && (!source || failed)) && <p className="canvas-message">
        {failed ? "This browser couldn’t open the clip. Try an MP4." : `Choose a clip for ${label}.`}
      </p>}
    </div>
    {(sample || (ready && !failed)) && <form className="coordinates" key={time} onSubmit={(event) => {
      event.preventDefault();
      if (video.current?.seeking) return;
      const values = new FormData(event.currentTarget);
      onMark([Number(values.get("x")), Number(values.get("y"))]);
    }}>
      <label>X <input name="x" type="number" required min="0" max={frameSize[0]} step="any" placeholder="px" /></label>
      <label>Y <input name="y" type="number" required min="0" max={frameSize[1]} step="any" placeholder="px" /></label>
      <button type="submit">Set point</button>
    </form>}
  </section>;
}
