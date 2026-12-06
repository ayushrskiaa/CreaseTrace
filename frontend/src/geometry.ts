export type Pixel = [number, number];
export type Position = [number, number, number];
export type Camera = number[][];
export type View = "a" | "b";
export type Pair = { time: number; a: Pixel; b: Pixel };
export type Point = { time: number; position: Position; reprojection_error_px: Pixel };
export type Replay = { points: Point[]; bounce: Point | null };

const dot = (a: Position, b: Position) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = (a: Position, b: Position): Position => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const unit = (vector: Position) => vector.map((value) => value / Math.hypot(...vector)) as Position;

function cameraAt(center: Position): Camera {
  const forward = unit([-center[0], 0.6 - center[1], 10 - center[2]]);
  const right = unit(cross(forward, [0, 1, 0]));
  const down = cross(forward, right);
  const axes = [right, down].map((axis, row) =>
    axis.map((value, i) => 580 * value + [320, 180][row] * forward[i]) as Position,
  );
  return [...axes, forward].map((axis) => [...axis, -dot(axis, center)]);
}

export const sampleCameras = [cameraAt([2.6, 3.4, -14]), cameraAt([-14, 3.8, 12])];
export const sampleDuration = 0.8;
export const sampleBounce = 0.6;

export function ballAt(t: number): Position {
  const altitude = t <= sampleBounce
    ? 0.04 + (sampleBounce - t) * (2.6 + t * 1.6)
    : 0.04 + (t - sampleBounce) * (3.2 - (t - sampleBounce) * 4.9);
  return [0.4 - t * 0.5, altitude, 1.2 + 20 * t];
}

export function project(camera: Camera, point: Position): Pixel {
  const transformed = camera.map((row) => dot(row.slice(0, 3) as Position, point) + row[3]);
  return [transformed[0] / transformed[2], transformed[1] / transformed[2]];
}

export const samplePairs: Pair[] = Array.from({ length: 17 }, (_, i) => {
  const time = i / 20;
  return { time, a: project(sampleCameras[0], ballAt(time)), b: project(sampleCameras[1], ballAt(time)) };
});

export function readCameras(text: string): Camera[] {
  const input: unknown = JSON.parse(text);
  const valid = (matrix: unknown): matrix is Camera =>
    Array.isArray(matrix) && matrix.length === 3 && matrix.every(
      (row) => Array.isArray(row) && row.length === 4 && row.every(
        (value) => typeof value === "number" && Number.isFinite(value),
      ),
    );
  if (!Array.isArray(input) || input.length !== 2 || !input.every(valid)) {
    throw new Error("The file must contain an array of two finite 3 × 4 projection matrices.");
  }
  return input;
}
