import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterId } from '../../game/gameConfig';
import { GLB_MODELS } from '../../game/glbLoader';

const CHARACTER_MODEL: Record<CharacterId, string> = {
  vex: GLB_MODELS.characters.hero,
  kira: GLB_MODELS.characters.heroKira,
  brutus: GLB_MODELS.characters.heroBrutus,
  nova: GLB_MODELS.characters.heroNova,
};

export default function CharacterStage({
  characterId,
  accent,
}: {
  characterId: CharacterId;
  accent: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    setStatus('loading');
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frameId = 0;
    let model: THREE.Group | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let activeAction: THREE.AnimationAction | null = null;
    const clock = new THREE.Clock();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 1.35, -4.5);
    camera.lookAt(0, 1.18, 0);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'absolute inset-0 h-full w-full touch-none';
    renderer.domElement.setAttribute('aria-label', 'Three-dimensional character model preview');
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xcde5f2, 0x17212c, 1.7));
    const key = new THREE.DirectionalLight(0xffe4bf, 3.1);
    key.position.set(-2.5, 4.5, -3.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(accent), 2.2);
    rim.position.set(3, 2.5, 2.2);
    scene.add(rim);
    const fill = new THREE.PointLight(0x91d7ff, 0.8, 8);
    fill.position.set(0, 1.4, -2.2);
    scene.add(fill);

    const plinthMaterial = new THREE.MeshStandardMaterial({
      color: 0x17212b,
      metalness: 0.72,
      roughness: 0.34,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.12, 48), plinthMaterial);
    plinth.position.y = -0.08;
    scene.add(plinth);
    const accentRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.012, 8, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(accent) })
    );
    accentRing.rotation.x = Math.PI / 2;
    accentRing.position.y = -0.01;
    scene.add(accentRing);

    const fitRenderer = () => {
      if (disposed) return;
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const observer = new ResizeObserver(fitRenderer);
    observer.observe(host);
    fitRenderer();

    const loader = new GLTFLoader();
    loader.load(
      CHARACTER_MODEL[characterId],
      (gltf) => {
        if (disposed) {
          disposeObject(gltf.scene);
          return;
        }
        model = gltf.scene;
        model.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = false;
            node.receiveShadow = false;
            node.frustumCulled = true;
          }
        });
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const targetHeight = 2.45;
        model.scale.setScalar(targetHeight / Math.max(0.01, size.y));
        model.position.set(-center.x * model.scale.x, 0, -center.z * model.scale.z);
        bounds.setFromObject(model);
        model.position.y -= bounds.min.y;
        scene.add(model);

        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          const idle = gltf.animations.find((clip) => /idle|stand/i.test(clip.name)) ?? gltf.animations[0];
          activeAction = mixer.clipAction(idle);
          activeAction.play();
        }
        setStatus('ready');
      },
      undefined,
      () => {
        if (!disposed) setStatus('error');
      }
    );

    let pointerDown = false;
    let pointerX = 0;
    const onPointerDown = (event: PointerEvent) => {
      pointerDown = true;
      pointerX = event.clientX;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pointerDown || !model) return;
      model.rotation.y += (event.clientX - pointerX) * 0.009;
      pointerX = event.clientX;
    };
    const onPointerUp = () => { pointerDown = false; };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const draw = () => {
      if (disposed || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      mixer?.update(dt);
      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(draw);
    };
    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(frameId);
      } else if (!disposed) {
        clock.getDelta();
        draw();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    draw();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      document.removeEventListener('visibilitychange', onVisibility);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      activeAction?.stop();
      mixer?.stopAllAction();
      if (model) disposeObject(model);
      plinth.geometry.dispose();
      plinthMaterial.dispose();
      accentRing.geometry.dispose();
      (accentRing.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [characterId, accent]);

  return (
    <div ref={hostRef} className="relative h-full min-h-[230px] w-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,rgba(65,103,127,.3),rgba(5,12,19,.06)_67%)]">
      {status === 'loading' && <div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] uppercase tracking-[.2em] text-slate-500">Loading character asset…</div>}
      {status === 'error' && <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-amber-200">Character model unavailable. Check the GLB asset in this build.</div>}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-1 text-[9px] uppercase tracking-[.2em] text-slate-400">Drag to rotate · GLB character model</div>
    </div>
  );
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
