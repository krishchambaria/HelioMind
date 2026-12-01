import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as THREE from "three";
import gsap from "gsap";
import "./SolarLoader.css";

export default function SolarLoader({ onComplete }) {
  const navigate = useNavigate();
  const handleEnter = () => {
    onComplete?.();
    navigate("/", { replace: true });
  };

  const mountRef = useRef(null);
  const [activeSection, setActiveSection] = useState(0);
  const scrollRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer;
    let animationFrame;
    let resizeObserver;
    let disposed = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#282C20");
    scene.fog = new THREE.Fog("#282C20", 13, 30);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(6.7, 4.7, 10.5);
    camera.lookAt(0.9, 2.15, 0);

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch (error) {
      console.error("Unable to initialize the 3D solar scene:", error);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);

    const ambient = new THREE.HemisphereLight("#F4F4ED", "#202419", 2.0);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#F4F4ED", 3.2);
    keyLight.position.set(-4, 9, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    scene.add(keyLight);

    const limeRim = new THREE.DirectionalLight("#D2FF00", 1.1);
    limeRim.position.set(5, 4, -6);
    scene.add(limeRim);

    const warmFill = new THREE.PointLight("#E7A84B", 28, 18);
    warmFill.position.set(4.5, 6, 2);
    scene.add(warmFill);

    // Subtle studio floor and circular technical plinth.
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({
        color: "#202419",
        roughness: 0.92,
        metalness: 0.05,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    const tracker = new THREE.Group();
    tracker.position.x = 1.0;
    scene.add(tracker);

    const graphite = new THREE.MeshStandardMaterial({
      color: "#343A2B",
      metalness: 0.82,
      roughness: 0.3,
    });
    const brushedMetal = new THREE.MeshStandardMaterial({
      color: "#A7AA96",
      metalness: 0.88,
      roughness: 0.24,
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      color: "#171B13",
      metalness: 0.72,
      roughness: 0.38,
    });
    const limeMaterial = new THREE.MeshStandardMaterial({
      color: "#D2FF00",
      emissive: "#D2FF00",
      emissiveIntensity: 0.18,
      metalness: 0.35,
      roughness: 0.3,
    });

    const addBox = (parent, size, material, position, castShadow = true) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size[0], size[1], size[2]),
        material
      );
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const addCylinder = (
      parent,
      radiusTop,
      radiusBottom,
      height,
      material,
      position,
      radialSegments = 24
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(
          radiusTop,
          radiusBottom,
          height,
          radialSegments
        ),
        material
      );
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Weighted base, mast and azimuth drive.
    addCylinder(tracker, 0.68, 0.78, 0.18, darkMetal, [0, 0.09, 0], 48);
    addCylinder(tracker, 0.42, 0.48, 0.12, graphite, [0, 0.22, 0], 40);
    addCylinder(tracker, 0.16, 0.23, 1.75, brushedMetal, [0, 1.12, 0], 32);
    addCylinder(tracker, 0.25, 0.25, 0.22, graphite, [0, 1.95, 0], 32);
    addCylinder(tracker, 0.19, 0.19, 0.1, limeMaterial, [0, 2.08, 0], 32);

    // Azimuth group rotates around the vertical mast.
    const azimuth = new THREE.Group();
    azimuth.position.set(0, 2.1, 0);
    tracker.add(azimuth);

    const yoke = addBox(
      azimuth,
      [1.25, 0.13, 0.18],
      graphite,
      [0, 0.08, 0]
    );
    yoke.rotation.z = 0.02;

    addCylinder(azimuth, 0.13, 0.13, 1.15, brushedMetal, [0, 0.08, 0], 24)
      .rotation.z = Math.PI / 2;

    // Elevation cradle and tilt axis.
    const tilt = new THREE.Group();
    tilt.position.set(0, 0.18, 0);
    azimuth.add(tilt);

    addBox(tilt, [0.16, 0.72, 0.16], graphite, [-1.45, 0, 0]);
    addBox(tilt, [0.16, 0.72, 0.16], graphite, [1.45, 0, 0]);

    const panelAssembly = new THREE.Group();
    panelAssembly.position.set(0, 0.34, 0);
    tilt.add(panelAssembly);

    // Panel frame and inset photovoltaic backing.
    addBox(panelAssembly, [4.35, 2.55, 0.16], darkMetal, [0, 0, 0]);
    addBox(panelAssembly, [4.19, 2.39, 0.045], graphite, [0, 0, 0.095]);

    const cellMaterial = new THREE.MeshPhysicalMaterial({
      color: "#183047",
      metalness: 0.48,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      emissive: "#10200A",
      emissiveIntensity: 0.12,
    });

    const cellGroup = new THREE.Group();
    const columns = 10;
    const rows = 6;
    const cellWidth = 0.397;
    const cellHeight = 0.365;
    const gapX = 0.018;
    const gapY = 0.018;

    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const cell = new THREE.Mesh(
          new THREE.BoxGeometry(cellWidth, cellHeight, 0.025),
          cellMaterial
        );
        cell.position.set(
          (column - (columns - 1) / 2) * (cellWidth + gapX),
          (row - (rows - 1) / 2) * (cellHeight + gapY),
          0.135
        );
        cell.castShadow = true;
        cellGroup.add(cell);
      }
    }
    panelAssembly.add(cellGroup);

    // Fine silver busbars and panel perimeter details.
    for (let column = 0; column <= columns; column += 1) {
      const x = (column - columns / 2) * 0.415;
      addBox(panelAssembly, [0.012, 2.28, 0.012], brushedMetal, [x, 0, 0.153], false);
    }
    for (let row = 0; row <= rows; row += 1) {
      const y = (row - rows / 2) * 0.397;
      addBox(panelAssembly, [4.12, 0.012, 0.012], brushedMetal, [0, y, 0.153], false);
    }

    // Rear support rails and two visible elevation actuators.
    addBox(panelAssembly, [3.8, 0.12, 0.12], graphite, [0, -0.82, -0.18]);
    addBox(panelAssembly, [3.8, 0.12, 0.12], graphite, [0, 0.82, -0.18]);

    const actuatorLeft = addCylinder(
      panelAssembly, 0.045, 0.045, 0.92, brushedMetal, [-1.18, -0.63, -0.36], 16
    );
    actuatorLeft.rotation.z = -0.55;

    const actuatorRight = addCylinder(
      panelAssembly, 0.045, 0.045, 0.92, brushedMetal, [1.18, -0.63, -0.36], 16
    );
    actuatorRight.rotation.z = 0.55;

    // Small lime status indicators on the frame.
    [-1.95, 1.95].forEach((x) => {
      const indicator = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 12, 12),
        limeMaterial
      );
      indicator.position.set(x, 1.12, 0.17);
      panelAssembly.add(indicator);
    });

    // Sun orb with a restrained halo.
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 40, 40),
      new THREE.MeshBasicMaterial({ color: "#E9C46A" })
    );
    sun.position.set(4.6, 5.2, -2.8);
    scene.add(sun);

    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.57, 32, 32),
      new THREE.MeshBasicMaterial({
        color: "#D2FF00",
        transparent: true,
        opacity: 0.075,
        depthWrite: false,
      })
    );
    sunHalo.position.copy(sun.position);
    scene.add(sunHalo);

    const sunLight = new THREE.PointLight("#E9C46A", 35, 22);
    sunLight.position.copy(sun.position);
    scene.add(sunLight);

    // Fine ground ring to give the product a studio-display presence.
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({
        color: "#D2FF00",
        transparent: true,
        opacity: 0.45,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(1, 0.025, 0);
    ring.scale.set(1.25, 0.72, 1);
    scene.add(ring);

    // A subtle animated tracking sweep.
    const initialAzimuth = -0.12;
    const initialElevation = -0.18;
    azimuth.rotation.y = initialAzimuth;
    tilt.rotation.x = initialElevation;

    const motion = gsap.timeline({ repeat: -1, yoyo: true });
    motion.to(
      azimuth.rotation,
      { y: 0.42, duration: 4.4, ease: "sine.inOut" },
      0
    );
    motion.to(
      tilt.rotation,
      { x: -0.48, duration: 4.4, ease: "sine.inOut" },
      0
    );
    motion.to(
      sun.position,
      { x: 3.5, y: 5.7, duration: 4.4, ease: "sine.inOut" },
      0
    );
    motion.to(
      sunHalo.position,
      { x: 3.5, y: 5.7, duration: 4.4, ease: "sine.inOut" },
      0
    );
    motion.to(
      sunLight.position,
      { x: 3.5, y: 5.7, duration: 4.4, ease: "sine.inOut" },
      0
    );

    const resize = () => {
      if (!mount || !renderer) return;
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
      animationFrame = requestAnimationFrame(render);
      renderer.render(scene, camera);
    };
    render();

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      motion.kill();
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container) return;
    const nextSection = Math.round(container.scrollTop / container.clientHeight);
    setActiveSection(Math.max(0, Math.min(5, nextSection)));
  };

  const goToSection = (index) => {
    const container = scrollRef.current;
    const target = container?.children[index];
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };


  return (
    <div className="solar-loader" aria-label="HelioMind introduction">
      <div className="solar-scene" ref={mountRef} />
      <div className="solar-vignette" aria-hidden="true" />

      <div className="loader-fixed-header">
        <div className="loader-brand">
          <span className="brand-mark" aria-hidden="true">H</span>
          <span>HELIOMIND</span>
        </div>
        <div className="loader-header-actions">
          <span className="loader-edition">SOLAR INTELLIGENCE SYSTEMS <i> / </i> 01</span>
          <Link to="/login" onClick={onComplete} className="loader-login-button">LOGIN</Link>
        </div>
      </div>

      <div className="loader-section-count" aria-live="polite">
        <span>{String(activeSection + 1).padStart(2, "0")}</span><i />06
      </div>
      <div className="loader-section-progress" aria-hidden="true">
        <span style={{ height: `${((activeSection + 1) / 6) * 100}%` }} />
      </div>

      <div className="loader-scroll" ref={scrollRef} onScroll={handleScroll}>
        <section className="loader-panel loader-panel-hero">
          <div className="loader-panel-content">
            <p className="loader-eyebrow"><span className="status-dot" /> INTELLIGENT DUAL-AXIS TRACKING</p>
            <h1>FOLLOW<br /><span>THE SUN.</span></h1>
            <p className="loader-subtitle">Precision movement. More meaningful energy.</p>
            <div className="loader-spec"><span>AZIMUTH CONTROL</span><i /><span>ELEVATION CONTROL</span></div>
          </div>
          <div className="loader-scroll-hint"><span className="scroll-mouse" /> SCROLL TO EXPLORE</div>
        </section>

        <section className="loader-panel">
          <div className="loader-panel-content loader-panel-narrow">
            <p className="loader-eyebrow">01 / THE CHALLENGE</p>
            <h2>THE SUN<br /><span>NEVER</span><br />STANDS STILL.</h2>
            <p className="loader-subtitle">A fixed solar panel cannot follow the changing position of the sun throughout the day. Every angle matters when the goal is to capture more light.</p>
            <div className="loader-fact-line"><b>01</b><span>FIXED POSITION</span><i /> <span>CHANGING SUNLIGHT</span></div>
          </div>
        </section>

        <section className="loader-panel">
          <div className="loader-panel-content loader-panel-narrow">
            <p className="loader-eyebrow">02 / THE SOLUTION</p>
            <h2>MOVE WITH<br /><span>THE LIGHT.</span></h2>
            <p className="loader-subtitle">HelioMind uses a dual-axis tracking approach to adjust panel orientation across azimuth and elevation, helping the solar array stay aligned with incoming sunlight.</p>
            <div className="loader-feature-pair"><div><b>AZIMUTH</b><span>Horizontal movement</span></div><div><b>ELEVATION</b><span>Vertical tilt</span></div></div>
          </div>
        </section>

        <section className="loader-panel">
          <div className="loader-panel-content loader-panel-narrow">
            <p className="loader-eyebrow">03 / CONNECTED HARDWARE</p>
            <h2>SENSORS<br /><span>IN SYNC.</span></h2>
            <p className="loader-subtitle">Light-dependent sensors provide directional light readings. The tracking mechanism uses those readings to guide panel movement across two axes.</p>
            <div className="loader-feature-pair"><div><b>LIGHT SENSING</b><span>LDR sensor inputs</span></div><div><b>MOTION</b><span>Dual servo actuation</span></div></div>
          </div>
        </section>

        <section className="loader-panel">
          <div className="loader-panel-content loader-panel-narrow">
            <p className="loader-eyebrow">04 / INTELLIGENT MONITORING</p>
            <h2>DATA INTO<br /><span>DECISIONS.</span></h2>
            <p className="loader-subtitle">Connected monitoring brings system readings together. Analytics and prediction help turn collected solar data into useful insights.</p>
            <div className="loader-feature-pair"><div><b>MONITOR</b><span>Live system readings</span></div><div><b>ANALYZE</b><span>Trends and predictions</span></div></div>
          </div>
        </section>

        <section className="loader-panel loader-panel-final">
          <div className="loader-panel-content loader-panel-narrow">
            <p className="loader-eyebrow"><span className="status-dot" /> SYSTEM READY</p>
            <h2>LET'S MAKE<br /><span>LIGHT COUNT.</span></h2>
            <p className="loader-subtitle">Your HelioMind workspace is ready. Enter the platform to monitor performance and explore your solar data.</p>
            <button className="loader-enter-button" type="button" onClick={handleEnter}>ENTER HELIOMIND <span aria-hidden="true">↗</span></button>
          </div>
          <div className="loader-final-footer"><span>ENGINEERED TO FOLLOW LIGHT</span><span>HELIOMIND <b>©</b></span></div>
        </section>
      </div>
    </div>
  );
}
