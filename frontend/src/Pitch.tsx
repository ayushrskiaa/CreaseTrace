import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Point } from "./geometry";

export function Pitch({ points, bounce, active }: { points: Point[]; bounce: Point | null; active?: Point }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<THREE.Scene | null>(null);
  const renderScene = useRef<(() => void) | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const element = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setError(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    element.prepend(renderer.domElement);
    const world = new THREE.Scene();
    scene.current = world;
    world.background = new THREE.Color("#102422");
    const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 120);
    camera.position.set(17, 14, 32);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 10);
    controls.maxPolarAngle = Math.PI / 2;
    controls.update();

    const field = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: "#20483e" }));
    field.rotation.x = -Math.PI / 2;
    field.position.set(0, -0.03, 10);
    world.add(field);
    const grid = new THREE.GridHelper(60, 60, "#336156", "#294f46");
    grid.position.set(0, -0.01, 10);
    world.add(grid);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 20.12), new THREE.MeshBasicMaterial({ color: "#ae9878" }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.z = 10.06;
    world.add(strip);
    const crease = new THREE.LineBasicMaterial({ color: "#f1e8d7" });
    const stumps = new THREE.MeshBasicMaterial({ color: "#f1e8d7" });
    for (const z of [0, 20.12]) {
      const lineZ = z === 0 ? 1.22 : z - 1.22;
      world.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-1.5, 0.015, lineZ), new THREE.Vector3(1.5, 0.015, lineZ),
        ]),
        crease,
      ));
      for (const x of [-0.1, 0, 0.1]) {
        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.71, 8), stumps);
        stump.position.set(x, 0.355, z);
        world.add(stump);
      }
    }

    const draw = () => renderer.render(world, camera);
    renderScene.current = draw;
    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element;
      if (!clientWidth || !clientHeight) return;
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(clientWidth, clientHeight);
      draw();
    });
    resize.observe(element);
    controls.addEventListener("change", draw);
    return () => {
      resize.disconnect();
      controls.dispose();
      world.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        if (mesh.material instanceof THREE.Material) mesh.material.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
      scene.current = null;
      renderScene.current = null;
    };
  }, []);

  useEffect(() => {
    const world = scene.current;
    if (!world) return;
    const marks = new THREE.Group();
    const vectors = points.map(({ position }) => new THREE.Vector3(...position));
    const trace = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(vectors),
      new THREE.LineDashedMaterial({ color: "#f1ac59", dashSize: 0.27, gapSize: 0.13 }),
    );
    trace.computeLineDistances();
    marks.add(trace);
    const measured = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(vectors),
      new THREE.PointsMaterial({ color: "#ffcb81", size: 0.14 }),
    );
    marks.add(measured);
    for (const [point, color, size] of [[bounce, "#ffad4f", 0.16], [active, "#ffffff", 0.12]] as const) {
      if (!point) continue;
      const marker = new THREE.Mesh(new THREE.SphereGeometry(size), new THREE.MeshBasicMaterial({ color }));
      marker.position.set(...point.position);
      marks.add(marker);
    }
    world.add(marks);
    renderScene.current?.();
    return () => {
      world.remove(marks);
      marks.traverse((object) => {
        const drawable = object as THREE.Mesh;
        drawable.geometry?.dispose();
        if (drawable.material instanceof THREE.Material) drawable.material.dispose();
      });
    };
  }, [points, bounce, active]);

  return <div className="pitch" ref={host} aria-label="Interactive 3D pitch">
    {error && <p className="canvas-message">Enable WebGL to open the 3D view.</p>}
    {!points.length && !error && <p className="canvas-message">Reconstruct marked frames to see the trajectory.</p>}
  </div>;
}
