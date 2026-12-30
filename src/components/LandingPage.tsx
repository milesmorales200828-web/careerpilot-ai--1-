import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { gsap } from 'gsap';

type LandingPageProps = {
  onLaunch: () => void;
  onSignIn: () => void;
};

function CareerRoadScene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 140);
    camera.position.set(0, 7.2, 17);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x9bc9e8, 1);
    host.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const keyLight = new THREE.PointLight(0x38bdf8, 45, 24);
    keyLight.position.set(-3, 5, 5);
    scene.add(keyLight);
    const goldLight = new THREE.PointLight(0xfbbf24, 38, 18);
    goldLight.position.set(0, 4, -8);
    scene.add(goldLight);

    const roadPoints = [
      new THREE.Vector3(-4.2, -1.3, 9),
      new THREE.Vector3(-2.7, -0.8, 4),
      new THREE.Vector3(-1.4, -0.2, -2),
      new THREE.Vector3(0.3, 0.5, -10),
      new THREE.Vector3(1.6, 1.2, -19),
      new THREE.Vector3(2.2, 1.8, -29),
    ];
    const roadCurve = new THREE.CatmullRomCurve3(roadPoints);

    // Bright sunrise sky and soft atmospheric lighting.
    scene.background = new THREE.Color(0x9bc9e8);
    scene.fog = new THREE.Fog(0x9bc9e8, 28, 78);
    scene.add(new THREE.HemisphereLight(0xeaf7ff, 0x536b82, 2.1));
    const sunLight = new THREE.DirectionalLight(0xffe3b0, 2.6);
    sunLight.position.set(-8, 15, 8);
    scene.add(sunLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: 0x718b78, roughness: 1, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -2.25, -22);
    scene.add(ground);

    // Layered distant hills give the road a real landscape to travel through.
    for (let i = 0; i < 9; i += 1) {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(1, 18, 12),
        new THREE.MeshStandardMaterial({
          color: i % 2 ? 0x718f9a : 0x829d91,
          roughness: 1,
          flatShading: true,
        }),
      );
      const side = i % 2 ? 1 : -1;
      hill.position.set(side * (8 + (i % 3) * 3), -1.4 + (i % 2) * 0.5, -22 - i * 3.5);
      hill.scale.set(5 + (i % 3) * 1.5, 4 + (i % 2) * 2, 7);
      scene.add(hill);
    }

    // Build a broad asphalt ribbon that follows the curved career path.
    const segments = 140;
    const frames = roadCurve.computeFrenetFrames(segments, false);
    const roadVertices: number[] = [];
    const roadIndices: number[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const point = roadCurve.getPointAt(i / segments);
      const side = frames.binormals[i];
      const left = point.clone().addScaledVector(side, -1.45);
      const right = point.clone().addScaledVector(side, 1.45);
      roadVertices.push(left.x, left.y, left.z, right.x, right.y, right.z);
      if (i < segments) {
        const a = i * 2;
        roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const roadGeometry = new THREE.BufferGeometry();
    roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(roadVertices, 3));
    roadGeometry.setIndex(roadIndices);
    roadGeometry.computeVertexNormals();
    const road = new THREE.Mesh(
      roadGeometry,
      new THREE.MeshStandardMaterial({ color: 0x344553, roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide }),
    );
    scene.add(road);

    // Reflective lane edges and short center markings make the road readable.
    const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x8bdcff, emissive: 0x168ac0, emissiveIntensity: 0.8, roughness: 0.35 });
    [-1.38, 1.38].forEach((offset) => {
      const edgePoints = roadCurve.getPoints(100).map((point, index, points) => {
        const tangent = roadCurve.getTangent(index / (points.length - 1));
        const side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
        return point.addScaledVector(side, offset);
      });
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePoints), 100, 0.035, 6, false), edgeMaterial));
    });
    const laneMaterial = new THREE.MeshBasicMaterial({ color: 0xe6f5ff });
    for (let i = 8; i < 130; i += 12) {
      const point = roadCurve.getPointAt(i / segments);
      const tangent = roadCurve.getTangentAt(i / segments);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.72), laneMaterial);
      dash.position.copy(point).add(new THREE.Vector3(0, 0.045, 0));
      dash.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      scene.add(dash);
    }

    const gates: THREE.Group[] = [];
    [-3, -12, -21].forEach((z, index) => {
      const gate = new THREE.Group();
      const material = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.1 + index * 0.25,
        metalness: 0.65,
        roughness: 0.28,
      });
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.9, 0.13), material);
      const right = left.clone();
      left.position.set(-1.15, 0.9, 0);
      right.position.set(1.15, 0.9, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.13, 0.13), material);
      top.position.y = 1.85;
      gate.add(left, right, top);
      gate.position.set(index === 0 ? -1.4 : index === 1 ? -0.5 : 0.5, -0.4 + index * 0.45, z);
      scene.add(gate);
      gates.push(gate);
    });

    const beacon = new THREE.Group();
    const beaconCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 1),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 2.2, metalness: 0.45, roughness: 0.2 }),
    );
    beaconCore.position.y = 1.15;
    beacon.add(beaconCore);
    const beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.035, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.position.y = 0.25;
    beacon.add(beaconRing);
    beacon.position.set(2.2, 1.3, -29);
    scene.add(beacon);

    const stars = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 140 }, () =>
        new THREE.Vector3((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 16, -Math.random() * 38),
      )),
      new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.035, transparent: true, opacity: 0.75 }),
    );
    scene.add(stars);

    if (!reducedMotion) {
      gsap.to(beacon.rotation, { y: Math.PI * 2, duration: 12, repeat: -1, ease: 'none' });
    }

    const resize = () => {
      const width = host.clientWidth || 1;
      const height = host.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const onResize = () => resize();
    window.addEventListener('resize', onResize);

    let frame = 0;
    let scrollProgress = 0;
    let targetScrollProgress = 0;
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScrollProgress = Math.min(1, Math.max(0, window.scrollY / max));
      if (reducedMotion) {
        scrollProgress = targetScrollProgress;
        render();
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    let animationId = 0;
    const render = () => {
      if (!reducedMotion) {
        frame += 0.008;
        scrollProgress += (targetScrollProgress - scrollProgress) * 0.075;
        beaconCore.rotation.x += 0.006;
        stars.rotation.y = Math.sin(frame * 0.25) * 0.025;
        beaconCore.scale.setScalar(1 + Math.sin(frame * 1.8) * 0.07);
      }
      // Travel with the page: the camera follows the career road from its
      // starting point toward the beacon instead of moving only inside the hero.
      const travel = scrollProgress;
      camera.position.set(
        Math.sin(travel * Math.PI * 2) * 0.65,
        7.2 + Math.sin(travel * Math.PI) * 0.35,
        17,
      );
      camera.lookAt(
        Math.sin(travel * Math.PI * 2) * 0.25,
        0.1 + Math.sin(travel * Math.PI) * 0.25,
        -10,
      );
      gates.forEach((gate, index) => {
        const milestoneProgress = Math.max(0, Math.min(1, (travel - index * 0.28) * 3.4));
        gate.rotation.y = milestoneProgress * 0.28;
        gate.scale.setScalar(0.92 + milestoneProgress * 0.08);
        const gateMaterial = (gate.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
        gateMaterial.emissiveIntensity = 0.35 + milestoneProgress * 1.65;
      });
      renderer.render(scene, camera);
      if (!reducedMotion) animationId = window.requestAnimationFrame(render);
    };
    render();

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      gsap.killTweensOf(beacon.rotation);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div ref={hostRef} className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {fallback && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-72 w-72 rounded-full border border-sky-400/20 bg-sky-400/5 shadow-[0_0_100px_rgba(56,189,248,.15)]" />
        </div>
      )}
    </div>
  );
}

export function LandingPage({ onLaunch, onSignIn }: LandingPageProps) {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#15263b] text-slate-100">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat" style={{ backgroundImage: "url('/career-road-bg.svg')" }} />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-r from-[#071526]/65 via-[#071526]/20 to-transparent" />
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="#home" className="flex items-center gap-3 font-display text-lg font-bold tracking-tight">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-sky-400/30 bg-sky-400/10 text-sky-300">✦</span>
          CareerPilot <span className="text-sky-400">AI</span>
        </a>
        <nav className="hidden items-center gap-8 text-sm text-slate-300 md:flex">
          <a href="#journey" className="transition hover:text-white">Your journey</a>
          <a href="#features" className="transition hover:text-white">Features</a>
          <button onClick={onSignIn} className="transition hover:text-white">Sign in</button>
        </nav>
        <button onClick={onLaunch} className="rounded-full border border-sky-300/40 bg-sky-400/10 px-4 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-400/20">Open app <span aria-hidden="true">↗</span></button>
      </header>

      <main id="home" className="relative z-10">
        <section className="relative isolate flex min-h-[760px] items-center">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071526]/35 via-[#071526]/15 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#070B19]/25 to-transparent" />
          <div className="relative z-10 mx-auto grid w-full max-w-7xl gap-10 px-5 pb-24 pt-16 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:items-center">
            <div className="max-w-2xl">
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/[0.07] px-4 py-2 text-xs font-semibold uppercase tracking-[.2em] text-sky-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" /> Your future, mapped by AI
              </div>
              <h1 className="font-display text-5xl font-bold leading-[1.08] tracking-[-.055em] text-white sm:text-6xl lg:text-7xl">
                Your career is a journey. <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-amber-300 bg-clip-text text-transparent">Make every step count.</span>
              </h1>
              <p className="mt-7 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">
                Turn your skills and ambitions into a clear path forward. Discover roles, understand your skill gaps, and build a learning roadmap with CareerPilot AI.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-4">
                <button onClick={onLaunch} className="rounded-full bg-gradient-to-r from-sky-400 to-indigo-500 px-7 py-4 text-sm font-bold text-[#07101f] shadow-[0_12px_40px_rgba(56,189,248,.25)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_50px_rgba(99,102,241,.35)]">Launch CareerPilot <span aria-hidden="true">→</span></button>
                <a href="#journey" className="rounded-full border border-white/15 px-7 py-4 text-sm font-semibold text-slate-200 transition hover:border-sky-300/50 hover:bg-white/5">Explore the journey</a>
              </div>
              <div className="mt-12 flex flex-wrap gap-x-8 gap-y-3 text-xs text-slate-400">
                <span>✦ AI-powered career insights</span><span>◎ Personalised roadmaps</span><span>↗ Skill-first growth</span>
              </div>
            </div>
            <div className="hidden min-h-[440px] lg:block" />
          </div>
        </section>

        <section id="journey" className="relative mx-auto max-w-7xl px-5 py-24 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.25em] text-sky-300">The road ahead</p>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">Three milestones. One direction: you.</h2>
            <p className="mt-5 leading-7 text-slate-400">A practical route from where you are today to the opportunities you want tomorrow.</p>
          </div>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {[
              ['01', 'Discover your strengths', 'Build your profile and map the skills, interests, and experience you already have.', 'sky'],
              ['02', 'Find your next skill', 'See how your current skills align with roles and identify what to learn next.', 'indigo'],
              ['03', 'Move with a roadmap', 'Turn your goals into structured learning steps and track your progress.', 'amber'],
            ].map(([number, title, description, tone]) => (
              <article key={number} className="group rounded-3xl border border-white/10 bg-white/[0.035] p-7 transition hover:-translate-y-1 hover:border-sky-300/30 hover:bg-white/[0.055]">
                <div className={`mb-8 grid h-12 w-12 place-items-center rounded-2xl border text-sm font-bold ${tone === 'sky' ? 'border-sky-300/30 bg-sky-300/10 text-sky-200' : tone === 'indigo' ? 'border-indigo-300/30 bg-indigo-300/10 text-indigo-200' : 'border-amber-300/30 bg-amber-300/10 text-amber-200'}`}>{number}</div>
                <h3 className="font-display text-xl font-bold text-white">{title}</h3>
                <p className="mt-4 text-sm leading-7 text-slate-400">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="features" className="border-y border-white/[0.07] bg-gradient-to-b from-[#0b1328]/85 to-[#070B19]/75">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.25em] text-indigo-300">Your career co-pilot</p>
              <h2 className="mt-4 font-display text-3xl font-bold text-white sm:text-5xl">Clarity for every career decision.</h2>
              <p className="mt-5 leading-7 text-slate-400">Bring your profile, job exploration, skill development, and learning plan into one focused workspace.</p>
              <button onClick={onLaunch} className="mt-8 rounded-full border border-sky-300/40 bg-sky-300/10 px-6 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-300/20">Explore your workspace →</button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['⌕', 'AI job discovery', 'Explore roles and get guidance matched to your skills.'],
                ['◈', 'Skill gap insights', 'Understand the strengths to build for your target role.'],
                ['↗', 'Learning roadmaps', 'Create structured plans and follow your progress.'],
                ['✧', 'AI career assistant', 'Get help with career questions and next steps.'],
              ].map(([icon, title, description]) => (
                <div key={title} className="rounded-2xl border border-white/10 bg-[#101a31]/70 p-6">
                  <span className="text-2xl text-sky-300">{icon}</span>
                  <h3 className="mt-5 font-display font-bold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-24 text-center sm:px-8">
          <p className="text-xs font-bold uppercase tracking-[.25em] text-amber-300">Your next chapter starts here</p>
          <h2 className="mx-auto mt-4 max-w-3xl font-display text-3xl font-bold text-white sm:text-5xl">Take the next step with confidence.</h2>
          <p className="mx-auto mt-5 max-w-xl leading-7 text-slate-400">Your goals deserve a plan. Start exploring your career path today.</p>
          <button onClick={onLaunch} className="mt-9 rounded-full bg-gradient-to-r from-sky-400 to-indigo-500 px-8 py-4 text-sm font-bold text-[#07101f] shadow-[0_12px_40px_rgba(56,189,248,.2)]">Open CareerPilot AI →</button>
        </section>
      </main>
      <footer className="relative z-10 border-t border-white/[0.07] px-5 py-8 text-center text-xs text-slate-500">© {new Date().getFullYear()} CareerPilot AI. Build your path, one step at a time.</footer>
    </div>
  );
}
