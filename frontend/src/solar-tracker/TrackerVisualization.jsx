import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { formatNumber } from '../utils/format';

function SolarTrackerScene({ position }) {
  const mountRef = useRef(null);
  const positionRef = useRef(position);
  positionRef.current = position;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    let renderer;
    let frame;
    let resizeObserver;
    let disposed = false;
    let drag = false;
    let lastX = 0;
    let lastY = 0;
    let targetCameraX = 5.4;
    let targetCameraY = 3.6;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#282C20');
    scene.fog = new THREE.Fog('#282C20', 12, 28);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
    camera.position.set(targetCameraX, targetCameraY, 7.4);
    camera.lookAt(0, 1.7, 0);

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (error) {
      console.error('Could not create tracker visualization:', error);
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight('#F4F4ED', '#202419', 2));
    const key = new THREE.DirectionalLight('#F4F4ED', 3.1);
    key.position.set(-4, 8, 6);
    key.castShadow = true;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#D2FF00', 1.1);
    rim.position.set(5, 4, -5);
    scene.add(rim);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.MeshStandardMaterial({ color: '#202419', roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    scene.add(ground);

    const metal = new THREE.MeshStandardMaterial({ color: '#A7AA96', metalness: 0.86, roughness: 0.27 });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#171B13', metalness: 0.76, roughness: 0.34 });
    const cellMat = new THREE.MeshPhysicalMaterial({
      color: '#17334A', metalness: 0.45, roughness: 0.24,
      clearcoat: 0.9, clearcoatRoughness: 0.18,
    });
    const tracker = new THREE.Group();
    scene.add(tracker);

    const cylinder = (parent, rt, rb, h, material, x, y, z, segments = 24) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    cylinder(tracker, 0.58, 0.68, 0.16, frameMat, 0, 0.08, 0, 40);
    cylinder(tracker, 0.16, 0.22, 1.65, metal, 0, 0.95, 0, 28);
    cylinder(tracker, 0.24, 0.24, 0.16, frameMat, 0, 1.82, 0, 28);

    const azimuth = new THREE.Group();
    azimuth.position.y = 1.9;
    tracker.add(azimuth);
    const crossbar = cylinder(azimuth, 0.055, 0.055, 1.18, metal, 0, 0.08, 0, 18);
    crossbar.rotation.z = Math.PI / 2;

    const elevation = new THREE.Group();
    elevation.position.y = 0.16;
    azimuth.add(elevation);

    const panel = new THREE.Group();
    panel.position.y = 0.38;
    elevation.add(panel);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.25, 0.14), frameMat);
    backing.castShadow = true;
    panel.add(backing);

    const inner = new THREE.Mesh(new THREE.BoxGeometry(3.76, 2.11, 0.035), metal);
    inner.position.z = 0.09;
    panel.add(inner);

    const cells = new THREE.Group();
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.325, 0.018), cellMat);
        cell.position.set((col - 4.5) * 0.372, (row - 2.5) * 0.348, 0.12);
        cell.castShadow = true;
        cells.add(cell);
      }
    }
    panel.add(cells);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.1, 0.1), metal);
    rail.position.set(0, -0.76, -0.22);
    panel.add(rail);
    [-1.28, 1.28].forEach((x) => {
      const actuator = cylinder(panel, 0.035, 0.035, 0.72, metal, x, -0.48, -0.27, 12);
      actuator.rotation.z = x < 0 ? -0.45 : 0.45;
    });

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 28, 28),
      new THREE.MeshBasicMaterial({ color: '#E9C46A' })
    );
    sun.position.set(3.8, 4.7, -2.5);
    scene.add(sun);
    const sunLight = new THREE.PointLight('#E9C46A', 22, 16);
    sunLight.position.copy(sun.position);
    scene.add(sunLight);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.012, 8, 80),
      new THREE.MeshBasicMaterial({ color: '#D2FF00', transparent: true, opacity: 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    ring.scale.set(1.35, 0.8, 1);
    scene.add(ring);

    const applyReportedPosition = () => {
      const actual = positionRef.current?.actual;
      if (actual?.azimuth != null) {
        gsap.to(azimuth.rotation, { y: THREE.MathUtils.degToRad(actual.azimuth), duration: 0.8, ease: 'power2.out' });
      }
      if (actual?.elevation != null) {
        gsap.to(elevation.rotation, { x: -THREE.MathUtils.degToRad(actual.elevation), duration: 0.8, ease: 'power2.out' });
      }
    };
    applyReportedPosition();
    const onReportedPosition = (event) => {
      const actual = event.detail;
      if (actual?.azimuth != null) gsap.to(azimuth.rotation, { y: THREE.MathUtils.degToRad(actual.azimuth), duration: 0.8, ease: 'power2.out' });
      if (actual?.elevation != null) gsap.to(elevation.rotation, { x: -THREE.MathUtils.degToRad(actual.elevation), duration: 0.8, ease: 'power2.out' });
    };
    window.addEventListener('heliomind:tracker-position', onReportedPosition);

    const onPointerDown = (event) => {
      drag = true;
      lastX = event.clientX;
      lastY = event.clientY;
      mount.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event) => {
      if (!drag) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      targetCameraX = THREE.MathUtils.clamp(targetCameraX - dx * 0.012, -7, 7);
      targetCameraY = THREE.MathUtils.clamp(targetCameraY + dy * 0.009, 2.1, 6.2);
    };
    const onPointerUp = () => { drag = false; };
    mount.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resize = () => {
      const width = Math.max(mount.clientWidth, 1);
      const height = Math.max(mount.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    const render = () => {
      if (disposed) return;
      frame = requestAnimationFrame(render);
      camera.position.x += (targetCameraX - camera.position.x) * 0.045;
      camera.position.y += (targetCameraY - camera.position.y) * 0.045;
      camera.lookAt(0, 1.65, 0);
      renderer.render(scene, camera);
    };
    render();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener('heliomind:tracker-position', onReportedPosition);
      mount.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      gsap.killTweensOf([azimuth.rotation, elevation.rotation]);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) {
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const actual = position?.actual;
    if (!actual) return;
    // Three.js scene reads the latest reported position on the next update via this event.
    window.dispatchEvent(new CustomEvent('heliomind:tracker-position', { detail: actual }));
  }, [position?.actual?.azimuth, position?.actual?.elevation]);

  return <div ref={mountRef} className="tracker-3d-scene" aria-label="Interactive 3D dual-axis solar tracker. Drag to orbit the camera." role="img" />;
}

export default function TrackerVisualization({ position }) {
  const hasActual = position?.actual?.azimuth != null || position?.actual?.elevation != null;
  return (
    <SectionCard
      title="Dual-Axis Orientation"
      actions={<StatusBadge tone={hasActual ? 'emerald' : 'muted'}>{hasActual ? 'Reported position' : 'Illustrative view · awaiting telemetry'}</StatusBadge>}
    >
      <div className="tracker-3d-wrap">
        <SolarTrackerScene position={position} />
        <div className="tracker-3d-hint">DRAG TO EXPLORE <span>↗</span></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="tracker-readout"><span>AZIMUTH</span><strong>{position?.actual?.azimuth != null ? `${formatNumber(position.actual.azimuth)}°` : '—'}</strong></div>
        <div className="tracker-readout"><span>ELEVATION</span><strong>{position?.actual?.elevation != null ? `${formatNumber(position.actual.elevation)}°` : '—'}</strong></div>
        <div className="tracker-readout"><span>REQUESTED AZ</span><strong>{position?.requested?.azimuth != null ? `${formatNumber(position.requested.azimuth)}°` : '—'}</strong></div>
        <div className="tracker-readout"><span>REQUESTED EL</span><strong>{position?.requested?.elevation != null ? `${formatNumber(position.requested.elevation)}°` : '—'}</strong></div>
      </div>
      <p className="mt-3 text-xs text-helio-muted">The model reflects reported tracker angles when available. Dragging changes only the camera view; it does not send commands to the hardware.</p>
    </SectionCard>
  );
}
