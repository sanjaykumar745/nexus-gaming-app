import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MutableRefObject,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Group, Mesh, Points as ThreePoints } from 'three';

interface RotationState {
  yaw: number;
  pitch: number;
  velocity: number;
}

interface ExosuitSceneProps {
  reducedMotion: boolean;
  rotation: MutableRefObject<RotationState>;
  invalidate: MutableRefObject<(() => void) | null>;
}

const FRONT_CONDUITS: [number, number, number][] = [
  [-0.28, 0.72, 0.47],
  [-0.52, 0.46, 0.48],
  [-0.61, 0.14, 0.43],
  [-0.57, -0.22, 0.4],
  [-0.4, -0.52, 0.39],
  [-0.39, -0.9, 0.36],
  [-0.57, -1.18, 0.3],
];

const BACK_CONDUITS: [number, number, number][] = [
  [0.26, 0.76, -0.4],
  [0.44, 0.46, -0.44],
  [0.43, 0.1, -0.43],
  [0.34, -0.28, -0.39],
  [0.31, -0.68, -0.36],
  [0.49, -1.02, -0.32],
  [0.55, -1.28, -0.28],
];

const MIRRORED_FRONT_CONDUITS = FRONT_CONDUITS.map(
  ([x, y, z]) => [-x, y, z] as [number, number, number]
);
const MIRRORED_BACK_CONDUITS = BACK_CONDUITS.map(
  ([x, y, z]) => [-x, y, z] as [number, number, number]
);

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener('change', updatePreference);
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  return reducedMotion;
}

function WireArmor({
  position,
  scale,
  rotation,
  opacity = 0.58,
  segments = 18,
}: {
  position: [number, number, number];
  scale: [number, number, number];
  rotation?: [number, number, number];
  opacity?: number;
  segments?: number;
}) {
  return (
    <mesh position={position} scale={scale} rotation={rotation}>
      <sphereGeometry args={[1, segments, Math.max(10, Math.round(segments * 0.72))]} />
      <meshBasicMaterial
        color="#58eaff"
        transparent
        opacity={opacity}
        wireframe
        depthWrite={false}
      />
    </mesh>
  );
}

function EnergyConduit({
  points,
  radius = 0.012,
  color = '#42eaff',
  reducedMotion,
}: {
  points: [number, number, number][];
  radius?: number;
  color?: string;
  reducedMotion: boolean;
}) {
  const curve = useMemo(() => {
    const curve = new CatmullRomCurve3(
      points.map(([x, y, z]) => new Vector3(x, y, z))
    );
    return curve;
  }, [points]);
  const geometry = useMemo(
    () => new TubeGeometry(curve, 32, radius, 5, false),
    [curve, radius]
  );
  const flow = useRef<Mesh | null>(null);

  useFrame(({ clock }) => {
    if (reducedMotion || !flow.current) return;
    flow.current.position.copy(curve.getPointAt((clock.getElapsedTime() * 0.12) % 1));
  });

  return (
    <>
      <mesh geometry={geometry}>
        <meshBasicMaterial color={color} transparent opacity={0.88} />
      </mesh>
      {!reducedMotion && (
        <mesh ref={flow} scale={0.022}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#e5ffff" />
        </mesh>
      )}
    </>
  );
}

function Reactor({ reducedMotion }: { reducedMotion: boolean }) {
  const reactor = useRef<Group | null>(null);
  const core = useRef<Mesh | null>(null);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const time = clock.getElapsedTime();
    if (reactor.current) reactor.current.rotation.z = time * 0.35;
    if (core.current) {
      const pulse = 1 + Math.sin(time * 2.4) * 0.08;
      core.current.scale.setScalar(pulse);
    }
  });

  return (
    <group position={[0, 0.16, 0.53]}>
      <group ref={reactor}>
        <mesh>
          <torusGeometry args={[0.34, 0.023, 7, 48]} />
          <meshBasicMaterial color="#d3fbff" transparent opacity={0.95} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 3]}>
          <torusGeometry args={[0.27, 0.012, 5, 40, Math.PI * 1.55]} />
          <meshBasicMaterial color="#1ccfff" transparent opacity={0.95} />
        </mesh>
        <mesh rotation={[0, 0, -Math.PI / 2.7]}>
          <torusGeometry args={[0.39, 0.009, 5, 40, Math.PI * 1.3]} />
          <meshBasicMaterial color="#6cf5ff" transparent opacity={0.76} />
        </mesh>
        <mesh ref={core} scale={0.18}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#efffff" />
        </mesh>
        <mesh scale={0.27}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#22cfff" transparent opacity={0.2} />
        </mesh>
      </group>
      <mesh position={[0, 0, -0.035]}>
        <torusGeometry args={[0.46, 0.012, 5, 48]} />
        <meshBasicMaterial color="#2cbde3" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function ParticleField({ reducedMotion }: { reducedMotion: boolean }) {
  const points = useRef<ThreePoints | null>(null);
  const geometry = useMemo(() => {
    const positions = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i += 1) {
      const angle = i * 2.399;
      const radius = 1.15 + (i % 7) * 0.11;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = -1.5 + ((i * 13) % 31) / 10;
      positions[i * 3 + 2] = Math.sin(angle) * 0.72;
    }
    const particleGeometry = new BufferGeometry();
    particleGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    return particleGeometry;
  }, []);

  useFrame(({ clock }) => {
    if (!reducedMotion && points.current) points.current.rotation.y = clock.getElapsedTime() * 0.04;
  });

  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial color="#8cf6ff" size={0.035} transparent opacity={0.78} sizeAttenuation />
    </points>
  );
}

function ExosuitScene({ reducedMotion, rotation, invalidate }: ExosuitSceneProps) {
  const model = useRef<Group | null>(null);
  const scanRing = useRef<Group | null>(null);
  const { invalidate: invalidateFrame } = useThree();

  useEffect(() => {
    invalidate.current = invalidateFrame;
    return () => {
      invalidate.current = null;
    };
  }, [invalidate, invalidateFrame]);

  useFrame(({ clock }) => {
    if (model.current) {
      const state = rotation.current;
      if (!reducedMotion && Math.abs(state.velocity) > 0.00015) {
        state.yaw += state.velocity;
        state.velocity *= 0.94;
      } else {
        state.velocity = 0;
      }
      model.current.rotation.set(state.pitch, state.yaw, 0);
    }

    if (!reducedMotion) {
      if (scanRing.current) scanRing.current.rotation.y = clock.getElapsedTime() * 0.16;
      invalidateFrame();
    }
  });

  return (
    <>
      <ambientLight intensity={0.8} />
      <group ref={model}>
        <SuitGeometry reducedMotion={reducedMotion} />
      </group>
      <group ref={scanRing}>
        <mesh position={[0, -1.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.36, 0.012, 5, 72]} />
          <meshBasicMaterial color="#42dfff" transparent opacity={0.62} />
        </mesh>
        <mesh position={[0, -1.78, 0]} rotation={[Math.PI / 2, 0.18, 0]}>
          <torusGeometry args={[1.08, 0.008, 5, 72]} />
          <meshBasicMaterial color="#88f7ff" transparent opacity={0.38} />
        </mesh>
        <mesh position={[0, -1.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.36, 0.024, 5, 48, Math.PI / 5]} />
          <meshBasicMaterial color="#b4fbff" transparent opacity={0.94} />
        </mesh>
      </group>
      <ParticleField reducedMotion={reducedMotion} />
    </>
  );
}

function SuitGeometry({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <>
      <WireArmor position={[0, -0.47, 0]} scale={[0.82, 1.08, 0.43]} segments={24} opacity={0.44} />
      <WireArmor position={[0, 0.18, 0.05]} scale={[0.88, 0.57, 0.42]} segments={22} opacity={0.42} />

      <WireArmor position={[0, 1.45, 0]} scale={[0.46, 0.54, 0.43]} segments={22} opacity={0.76} />
      <WireArmor position={[0, 1.09, 0.04]} scale={[0.38, 0.18, 0.37]} opacity={0.7} />
      <WireArmor position={[0, 1.54, 0.407]} scale={[0.34, 0.13, 0.035]} opacity={0.95} />
      <mesh position={[-0.145, 1.55, 0.453]} scale={0.045}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#e8ffff" />
      </mesh>
      <mesh position={[0.145, 1.55, 0.453]} scale={0.045}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#e8ffff" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={`helmet-fin-${side}`} position={[side * 0.42, 1.42, -0.02]}>
          <WireArmor position={[side * 0.06, 0.02, 0]} scale={[0.13, 0.3, 0.16]} rotation={[0, 0, side * -0.3]} opacity={0.66} />
          <mesh position={[side * 0.055, 0.02, 0.08]} rotation={[0, 0, side * -0.3]}>
            <boxGeometry args={[0.1, 0.34, 0.012]} />
            <meshBasicMaterial color="#54eaff" wireframe transparent opacity={0.8} />
          </mesh>
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={`shoulder-${side}`}>
          <WireArmor
            position={[side * 0.91, 0.48, 0]}
            scale={[0.48, 0.4, 0.43]}
            rotation={[0, 0, side * -0.12]}
            segments={20}
            opacity={0.72}
          />
          <WireArmor position={[side * 1.16, 0.36, 0.05]} scale={[0.25, 0.22, 0.37]} opacity={0.82} />
          <WireArmor position={[side * 1.17, -0.15, 0]} scale={[0.31, 0.52, 0.31]} rotation={[0, 0, side * -0.08]} opacity={0.64} />
          <WireArmor position={[side * 1.24, -0.77, 0.015]} scale={[0.33, 0.51, 0.34]} rotation={[0, 0, side * 0.06]} opacity={0.75} />
          <WireArmor position={[side * 1.2, -1.23, 0.045]} scale={[0.34, 0.18, 0.35]} opacity={0.74} />
          <mesh position={[side * 1.2, -0.77, 0.333]} rotation={[0, 0, side * 0.08]}>
            <boxGeometry args={[0.3, 0.54, 0.012]} />
            <meshBasicMaterial color="#a2f9ff" wireframe transparent opacity={0.72} />
          </mesh>
          <mesh position={[side * 0.96, 0.54, 0.36]} rotation={[0, 0, side * -0.15]}>
            <torusGeometry args={[0.2, 0.012, 5, 32]} />
            <meshBasicMaterial color="#75f2ff" transparent opacity={0.8} />
          </mesh>
          <mesh position={[side * 1.18, -0.16, 0.05]}>
            <torusGeometry args={[0.25, 0.013, 5, 32]} />
            <meshBasicMaterial color="#5ae7ff" transparent opacity={0.7} />
          </mesh>
          <WireArmor position={[side * 0.42, -0.28, -0.39]} scale={[0.28, 0.32, 0.12]} opacity={0.74} />
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={`chest-panel-${side}`}>
          <WireArmor
            position={[side * 0.38, 0.27, 0.35]}
            scale={[0.39, 0.33, 0.12]}
            rotation={[0, 0, side * -0.12]}
            segments={16}
            opacity={0.84}
          />
          <mesh position={[side * 0.39, 0.25, 0.455]} rotation={[0, 0, side * -0.12]}>
            <boxGeometry args={[0.48, 0.025, 0.012]} />
            <meshBasicMaterial color="#bcfbff" transparent opacity={0.8} />
          </mesh>
          <WireArmor position={[side * 0.27, -0.65, 0.35]} scale={[0.25, 0.21, 0.1]} opacity={0.72} />
          <mesh position={[side * 0.36, -0.84, 0.385]}>
            <boxGeometry args={[0.44, 0.018, 0.014]} />
            <meshBasicMaterial color="#53dff8" transparent opacity={0.72} />
          </mesh>
        </group>
      ))}

      <WireArmor position={[0, -0.33, 0.4]} scale={[0.22, 0.25, 0.09]} opacity={0.74} />
      <WireArmor position={[0, -0.72, 0.39]} scale={[0.21, 0.19, 0.08]} opacity={0.75} />
      <Reactor reducedMotion={reducedMotion} />

      {[-1, 1].map((side) => (
        <group key={`waist-${side}`}>
          <mesh position={[side * 0.53, -1.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.43, 0.026, 6, 32, Math.PI]} />
            <meshBasicMaterial color="#4cdfff" transparent opacity={0.75} />
          </mesh>
          <WireArmor position={[side * 0.48, -1.33, 0]} scale={[0.32, 0.2, 0.35]} opacity={0.7} />
        </group>
      ))}

      <WireArmor position={[0, -1.37, 0]} scale={[0.67, 0.22, 0.37]} opacity={0.65} />
      <WireArmor position={[0, -1.5, 0.05]} scale={[0.57, 0.12, 0.33]} opacity={0.68} />

      <WireArmor position={[0, -0.3, -0.37]} scale={[0.5, 0.74, 0.12]} opacity={0.8} />
      <WireArmor position={[0, 0.32, -0.35]} scale={[0.68, 0.33, 0.13]} opacity={0.69} />
      <WireArmor position={[0, -1.02, -0.3]} scale={[0.57, 0.28, 0.12]} opacity={0.73} />
      {Array.from({ length: 5 }, (_, index) => (
        <mesh key={`spine-rib-${index}`} position={[0, 0.4 - index * 0.25, -0.49]}>
          <torusGeometry args={[0.3 - index * 0.018, 0.012, 5, 32]} />
          <meshBasicMaterial color="#6deeff" transparent opacity={0.78} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <group key={`back-module-${side}`}>
          <WireArmor position={[side * 0.47, 0.58, -0.28]} scale={[0.23, 0.32, 0.18]} opacity={0.75} />
          <WireArmor position={[side * 0.39, -0.38, -0.41]} scale={[0.24, 0.35, 0.12]} opacity={0.7} />
          <mesh position={[side * 0.43, 0.56, -0.46]}>
            <boxGeometry args={[0.22, 0.42, 0.03]} />
            <meshBasicMaterial color="#43dff5" wireframe transparent opacity={0.7} />
          </mesh>
          {[0, 1, 2].map((vent) => (
            <mesh key={`vent-${vent}`} position={[side * 0.42, -0.27 - vent * 0.09, -0.52]}>
              <boxGeometry args={[0.18, 0.018, 0.012]} />
              <meshBasicMaterial color="#75edff" transparent opacity={0.8} />
            </mesh>
          ))}
        </group>
      ))}

      <EnergyConduit points={FRONT_CONDUITS} reducedMotion={reducedMotion} />
      <EnergyConduit points={MIRRORED_FRONT_CONDUITS} reducedMotion={reducedMotion} />
      <EnergyConduit points={BACK_CONDUITS} color="#32bfe7" reducedMotion={reducedMotion} />
      <EnergyConduit points={MIRRORED_BACK_CONDUITS} color="#32bfe7" reducedMotion={reducedMotion} />
      <EnergyConduit
        points={[
          [-0.14, 1.02, 0.25],
          [-0.12, 0.82, 0.42],
          [0, 0.68, 0.48],
          [0.12, 0.82, 0.42],
          [0.14, 1.02, 0.25],
        ]}
        color="#9df9ff"
        radius={0.009}
        reducedMotion={reducedMotion}
      />
    </>
  );
}

export function HolographicExosuitSection() {
  const reducedMotion = useReducedMotion();
  const rotation = useRef<RotationState>({ yaw: -0.12, pitch: 0.02, velocity: 0 });
  const invalidate = useRef<(() => void) | null>(null);
  const drag = useRef({ active: false, lastX: 0, lastY: 0 });

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType !== 'touch') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { active: true, lastX: event.clientX, lastY: event.clientY };
    rotation.current.velocity = 0;
    event.preventDefault();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    const deltaX = event.clientX - drag.current.lastX;
    const deltaY = event.clientY - drag.current.lastY;
    rotation.current.yaw += deltaX * 0.009;
    rotation.current.pitch = Math.max(
      -0.48,
      Math.min(0.48, rotation.current.pitch + deltaY * 0.005)
    );
    rotation.current.velocity = deltaX * 0.0008;
    drag.current.lastX = event.clientX;
    drag.current.lastY = event.clientY;
    invalidate.current?.();
    event.preventDefault();
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (reducedMotion) rotation.current.velocity = 0;
    invalidate.current?.();
  };

  const handlePointerCancel = () => {
    drag.current.active = false;
    rotation.current.velocity = 0;
    invalidate.current?.();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const turn = 0.16;
    switch (event.key) {
      case 'ArrowLeft':
        rotation.current.yaw -= turn;
        break;
      case 'ArrowRight':
        rotation.current.yaw += turn;
        break;
      case 'ArrowUp':
        rotation.current.pitch = Math.max(-0.48, rotation.current.pitch - turn);
        break;
      case 'ArrowDown':
        rotation.current.pitch = Math.min(0.48, rotation.current.pitch + turn);
        break;
      default:
        return;
    }

    rotation.current.velocity = 0;
    invalidate.current?.();
    event.preventDefault();
  };

  return (
    <section
      id="holographic-exosuit"
      className="relative overflow-hidden border-y border-cyan-300/10 bg-[#07121b] px-4 py-16 sm:px-6 lg:py-24"
      aria-labelledby="holographic-exosuit-title"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(8,145,178,0.12),transparent_58%)]" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12">
        <div className="order-2 max-w-xl lg:order-1">
          <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.35em] text-cyan-300">
            NEXUS // HOLOGRAPHIC ARMORY
          </p>
          <h2
            id="holographic-exosuit-title"
            className="font-display text-4xl font-bold uppercase leading-[0.98] tracking-wide text-white sm:text-5xl lg:text-6xl"
          >
            Sentinel
            <span className="block text-cyan-300">Exosuit</span>
          </h2>
          <p className="mt-5 max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
            A live 3D armor projection, engineered for every angle. Drag the
            hologram to inspect its reactor, articulated plating, and rear
            power spine.
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            {['360° ROTATION', 'ARC REACTOR', 'ENERGY CONDUITS'].map((feature) => (
              <span
                key={feature}
                className="border border-cyan-300/20 bg-cyan-300/[0.04] px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] text-cyan-100/80"
              >
                {feature}
              </span>
            ))}
          </div>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-slate-500">
            {reducedMotion
              ? 'Drag to rotate · Reduced motion enabled'
              : 'Drag to rotate · Release for momentum'}
          </p>
        </div>

        <div
          className="nexus-exosuit__viewport order-1 h-[390px] w-full cursor-grab touch-none select-none active:cursor-grabbing sm:h-[480px] lg:order-2"
          role="group"
          tabIndex={0}
          aria-label="Interactive 3D holographic exosuit. Drag to rotate or use the arrow keys."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handlePointerCancel}
          onKeyDown={handleKeyDown}
        >
          <Canvas
            camera={{ position: [0, 0, 7.4], fov: 40 }}
            dpr={[1, 1.35]}
            frameloop={reducedMotion ? 'demand' : 'always'}
            gl={{
              alpha: true,
              antialias: false,
              powerPreference: 'low-power',
            }}
            fallback={
              <div className="grid h-full place-items-center border border-cyan-300/20 font-mono text-sm text-cyan-100">
                3D hologram unavailable in this browser.
              </div>
            }
          >
            <ExosuitScene
              reducedMotion={reducedMotion}
              rotation={rotation}
              invalidate={invalidate}
            />
          </Canvas>
          <div className="pointer-events-none absolute bottom-7 left-1/2 h-5 w-56 -translate-x-1/2 rounded-[50%] border border-cyan-300/35 shadow-[0_0_30px_rgba(34,211,238,0.16)]" />
        </div>
      </div>
    </section>
  );
}
