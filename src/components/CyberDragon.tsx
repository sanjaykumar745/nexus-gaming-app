import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Shape,
  TubeGeometry,
  Vector3,
} from 'three';

import './CyberDragon.css';

interface CyberDragonProps {
  logoRef: RefObject<HTMLAnchorElement | null>;
}

interface FlightLayout {
  curve: CatmullRomCurve3 | null;
}

interface PointerOffset {
  x: number;
  y: number;
}

const TAIL_SEGMENTS = Array.from({ length: 8 }, (_, index) => index);
const LEGS = [
  { x: -0.38, z: 0.3, phase: 0 },
  { x: -0.38, z: -0.28, phase: Math.PI },
  { x: 0.48, z: 0.3, phase: Math.PI },
  { x: 0.48, z: -0.28, phase: 0 },
];

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', updatePreference);
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  return reducedMotion;
}

function DragonWings({
  nearWing,
  farWing,
}: {
  nearWing: React.MutableRefObject<Group | null>;
  farWing: React.MutableRefObject<Group | null>;
}) {
  const wingShape = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(0, 0);
    shape.lineTo(-0.18, 0.58);
    shape.lineTo(-0.8, 1.42);
    shape.lineTo(-1.3, 1.58);
    shape.lineTo(-1.22, 0.82);
    shape.lineTo(-1.78, 1.12);
    shape.lineTo(-1.94, 1.06);
    shape.lineTo(-1.62, 0.36);
    shape.lineTo(-2.02, 0.48);
    shape.lineTo(-1.78, -0.08);
    shape.lineTo(-1.16, -0.38);
    shape.lineTo(-0.26, -0.3);
    shape.closePath();
    return shape;
  }, []);

  return (
    <>
      <group ref={farWing} position={[-0.38, 0.14, -0.3]} scale={[1, -0.82, 0.72]}>
        <mesh>
          <shapeGeometry args={[wingShape]} />
          <meshStandardMaterial
            color="#0754a4"
            emissive="#063b75"
            emissiveIntensity={0.7}
            metalness={0.5}
            roughness={0.32}
            side={DoubleSide}
            transparent
            opacity={0.8}
          />
        </mesh>
        <mesh position={[-0.76, 0.64, 0.015]} rotation={[0, 0, -0.74]}>
          <cylinderGeometry args={[0.035, 0.055, 1.35, 7]} />
          <meshStandardMaterial color="#42dfff" metalness={0.8} roughness={0.22} />
        </mesh>
        <mesh position={[-1.28, 0.22, 0.018]} rotation={[0, 0, -0.28]}>
          <cylinderGeometry args={[0.026, 0.04, 1.08, 7]} />
          <meshStandardMaterial color="#20bfff" metalness={0.8} roughness={0.22} />
        </mesh>
      </group>

      <group ref={nearWing} position={[-0.42, 0.2, 0.32]}>
        <mesh>
          <shapeGeometry args={[wingShape]} />
          <meshStandardMaterial
            color="#0870cf"
            emissive="#07549d"
            emissiveIntensity={0.75}
            metalness={0.52}
            roughness={0.28}
            side={DoubleSide}
            transparent
            opacity={0.88}
          />
        </mesh>
        <mesh position={[-0.78, 0.68, 0.03]} rotation={[0, 0, -0.76]}>
          <cylinderGeometry args={[0.04, 0.065, 1.45, 7]} />
          <meshStandardMaterial color="#8af7ff" emissive="#22cfff" emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[-1.34, 0.28, 0.035]} rotation={[0, 0, -0.3]}>
          <cylinderGeometry args={[0.028, 0.045, 1.16, 7]} />
          <meshStandardMaterial color="#2bd4ff" emissive="#087ec8" emissiveIntensity={0.9} />
        </mesh>
        <mesh position={[-1.04, 0.91, 0.045]} scale={[0.12, 0.08, 0.035]}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshBasicMaterial color="#bdffff" />
        </mesh>
      </group>
    </>
  );
}

function CyberSpine() {
  const trailCurve = useMemo(
    () =>
      new CatmullRomCurve3([
        new Vector3(-2.9, -0.32, 0),
        new Vector3(-2.35, -0.2, 0.02),
        new Vector3(-1.8, -0.12, 0.03),
        new Vector3(-1.2, -0.04, 0.03),
        new Vector3(-0.56, 0.05, 0.02),
      ]),
    []
  );
  const energyTrail = useMemo(
    () => new TubeGeometry(trailCurve, 36, 0.027, 6, false),
    [trailCurve]
  );

  return (
    <>
      <mesh geometry={energyTrail}>
        <meshBasicMaterial color="#37dfff" transparent opacity={0.82} />
      </mesh>
      {TAIL_SEGMENTS.map((segment) => (
        <mesh
          key={`spine-${segment}`}
          position={[-0.62 + segment * 0.18, 0.34 + Math.sin(segment * 0.5) * 0.05, 0]}
          rotation={[0, 0, -0.46]}
          scale={[0.11, 0.24 - segment * 0.012, 0.12]}
        >
          <coneGeometry args={[1, 1, 6]} />
          <meshStandardMaterial
            color="#63eaff"
            emissive="#0aa8ef"
            emissiveIntensity={1.4}
            metalness={0.65}
            roughness={0.2}
          />
        </mesh>
      ))}
    </>
  );
}

function EnergyParticles() {
  const points = useRef<import('three').Points | null>(null);
  const geometry = useMemo(() => {
    const positions = new Float32Array(34 * 3);
    for (let index = 0; index < 34; index += 1) {
      const angle = index * 2.399;
      const radius = 0.5 + (index % 6) * 0.12;
      positions[index * 3] = -0.6 + Math.cos(angle) * radius;
      positions[index * 3 + 1] = Math.sin(angle) * radius * 0.56;
      positions[index * 3 + 2] = ((index % 5) - 2) * 0.16;
    }
    const particleGeometry = new BufferGeometry();
    particleGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    return particleGeometry;
  }, []);

  useFrame(({ clock }) => {
    if (points.current) points.current.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.12;
  });

  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial
        color="#72f6ff"
        size={0.07}
        transparent
        opacity={0.86}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

function DragonModel({
  layout,
  pointer,
  compact,
}: {
  layout: React.MutableRefObject<FlightLayout>;
  pointer: React.MutableRefObject<PointerOffset>;
  compact: boolean;
}) {
  const dragon = useRef<Group | null>(null);
  const nearWing = useRef<Group | null>(null);
  const farWing = useRef<Group | null>(null);
  const head = useRef<Group | null>(null);
  const neck = useRef<Group | null>(null);
  const core = useRef<Group | null>(null);
  const legGroups = useRef<(Group | null)[]>([]);
  const tailGroups = useRef<(Group | null)[]>([]);

  useFrame(({ clock, size }) => {
    const curve = layout.current.curve;
    const root = dragon.current;
    if (!curve || !root) return;

    const time = clock.elapsedTime;
    const progress = (time * 0.045) % 1;
    const point = curve.getPointAt(progress);
    const tangent = curve.getTangentAt(progress);
    const zoom = compact ? 48 : 68;
    const aimX = point.x + pointer.current.x * 17;
    const aimY = point.y + pointer.current.y * 12;
    root.position.set((aimX - size.width / 2) / zoom, (size.height / 2 - aimY) / zoom, 0);
    root.rotation.z = Math.atan2(-tangent.y, tangent.x) + Math.sin(time * 0.8) * 0.035;
    const logoOrbitScale = progress < 0.24 ? 0.42 : 1;
    root.scale.setScalar((compact ? 0.31 : 0.66) * logoOrbitScale);
    root.position.y += Math.sin(time * 2.1) * 0.045;
    root.rotation.y = Math.sin(time * 1.4) * 0.12;

    const flap = Math.sin(time * 4.1);
    if (nearWing.current) nearWing.current.rotation.z = 0.2 + flap * 0.56;
    if (farWing.current) farWing.current.rotation.z = -0.16 - flap * 0.5;
    if (head.current) {
      head.current.rotation.z = Math.sin(time * 1.6) * 0.08;
      head.current.rotation.y = Math.sin(time * 0.9) * 0.08;
    }
    if (neck.current) neck.current.rotation.z = Math.sin(time * 1.45 + 0.7) * 0.07;
    if (core.current) {
      const pulse = 1 + Math.sin(time * 3.2) * 0.1;
      core.current.scale.setScalar(pulse);
    }
    legGroups.current.forEach((leg, index) => {
      if (leg) leg.rotation.z = Math.sin(time * 3.6 + LEGS[index].phase) * 0.2;
    });
    tailGroups.current.forEach((segment, index) => {
      if (segment) segment.rotation.z = Math.sin(time * 2.5 - index * 0.38) * 0.1;
    });
  });

  return (
    <group ref={dragon}>
      <ambientLight intensity={0.95} />
      <pointLight position={[0.2, 0.1, 2.2]} color="#16cfff" intensity={1.25} distance={5.5} />
      <group ref={neck} position={[0.62, 0.08, 0]}>
        {[0, 1, 2].map((segment) => (
          <mesh key={`neck-${segment}`} position={[segment * 0.24, 0.14 + segment * 0.1, 0]} scale={[0.38, 0.31 - segment * 0.025, 0.33 - segment * 0.025]}>
            <sphereGeometry args={[1, 14, 11]} />
            <meshStandardMaterial color="#116fc0" emissive="#073970" emissiveIntensity={0.8} metalness={0.62} roughness={0.3} />
          </mesh>
        ))}
        <group ref={head} position={[0.78, 0.34, 0.02]}>
          <mesh scale={[0.43, 0.31, 0.35]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshStandardMaterial color="#0d64b5" emissive="#073970" emissiveIntensity={0.8} metalness={0.68} roughness={0.24} />
          </mesh>
          <mesh position={[0.34, -0.1, 0.02]} scale={[0.45, 0.16, 0.25]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#1680d1" metalness={0.58} roughness={0.25} />
          </mesh>
          <mesh position={[0.42, -0.19, 0.04]} scale={[0.27, 0.045, 0.2]}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color="#061b3c" metalness={0.4} roughness={0.35} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={`horn-${side}`} position={[-0.12, 0.22, side * 0.2]} rotation={[side * 0.24, 0, -0.48]}>
              <mesh scale={[0.12, 0.42, 0.12]}>
                <coneGeometry args={[1, 1, 7]} />
                <meshStandardMaterial color="#7feeff" emissive="#00a9ef" emissiveIntensity={0.9} metalness={0.78} roughness={0.2} />
              </mesh>
            </group>
          ))}
          {[-1, 1].map((side) => (
            <mesh key={`eye-${side}`} position={[0.16, 0.08, side * 0.292]} scale={[0.12, 0.085, 0.045]}>
              <sphereGeometry args={[1, 12, 10]} />
              <meshStandardMaterial color="#dcffff" emissive="#45f4ff" emissiveIntensity={3.5} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0.54, -0.075, 0.04]} scale={[0.07, 0.035, 0.035]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#a6fbff" />
          </mesh>
        </group>
      </group>

      <mesh scale={[0.94, 0.48, 0.42]}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshStandardMaterial color="#0a4f9d" emissive="#062d5b" emissiveIntensity={0.9} metalness={0.66} roughness={0.27} />
      </mesh>
      <mesh position={[-0.12, -0.04, 0.36]} scale={[0.52, 0.31, 0.1]}>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#0aa8e8" emissive="#067cbe" emissiveIntensity={0.8} metalness={0.78} roughness={0.22} />
      </mesh>
      <group ref={core} position={[0.2, 0.02, 0.46]}>
        <mesh scale={0.22}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#c5ffff" toneMapped={false} />
        </mesh>
        <mesh scale={0.37}>
          <sphereGeometry args={[1, 14, 10]} />
          <meshBasicMaterial color="#18cfff" transparent opacity={0.24} depthWrite={false} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.38, 0.035, 7, 24]} />
          <meshBasicMaterial color="#84f9ff" />
        </mesh>
        <pointLight color="#18ddff" intensity={1.1} distance={2.2} />
      </group>

      <mesh position={[-0.12, 0.44, 0.02]} rotation={[0, 0, -0.42]} scale={[0.14, 0.22, 0.12]}>
        <coneGeometry args={[1, 1, 6]} />
        <meshStandardMaterial color="#a0f4ff" emissive="#13baff" emissiveIntensity={1.3} metalness={0.72} roughness={0.2} />
      </mesh>
      <mesh position={[0.45, 0.3, 0.02]} rotation={[0, 0, -0.5]} scale={[0.1, 0.16, 0.1]}>
        <coneGeometry args={[1, 1, 6]} />
        <meshStandardMaterial color="#75eaff" emissive="#12bfff" emissiveIntensity={1.2} metalness={0.7} roughness={0.2} />
      </mesh>

      {LEGS.map((leg, index) => (
        <group
          key={`leg-${index}`}
          ref={(element) => { legGroups.current[index] = element; }}
          position={[leg.x, -0.26, leg.z]}
        >
          <mesh position={[0, -0.17, 0]} rotation={[0, 0, 0.32]} scale={[0.15, 0.34, 0.15]}>
            <capsuleGeometry args={[0.45, 0.45, 4, 8]} />
            <meshStandardMaterial color="#0e6fba" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0.1, -0.39, 0.02]} scale={[0.22, 0.09, 0.16]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#1684cb" metalness={0.65} roughness={0.25} />
          </mesh>
          {[-0.08, 0.02, 0.12].map((offset) => (
            <mesh key={`claw-${offset}`} position={[0.23, -0.42, offset]} rotation={[0, 0, -0.5]} scale={0.045}>
              <coneGeometry args={[1, 1, 5]} />
              <meshStandardMaterial color="#b5faff" emissive="#1dbbfa" emissiveIntensity={0.75} metalness={0.8} roughness={0.18} />
            </mesh>
          ))}
        </group>
      ))}

      {TAIL_SEGMENTS.map((segment) => (
        <group
          key={`tail-${segment}`}
          ref={(element) => { tailGroups.current[segment] = element; }}
          position={[-0.76 - segment * 0.29, -0.07 - segment * 0.035, 0]}
        >
          <mesh scale={[0.3 - segment * 0.022, 0.22 - segment * 0.012, 0.25 - segment * 0.018]}>
            <sphereGeometry args={[1, 12, 9]} />
            <meshStandardMaterial color="#0c5ba7" emissive="#063461" emissiveIntensity={0.7} metalness={0.7} roughness={0.28} />
          </mesh>
          {segment < 6 && (
            <mesh position={[0, 0.17, 0]} rotation={[0, 0, -0.35]} scale={[0.07, 0.15, 0.07]}>
              <coneGeometry args={[1, 1, 6]} />
              <meshStandardMaterial color="#60e9ff" emissive="#0aa8e8" emissiveIntensity={1.1} metalness={0.72} roughness={0.2} />
            </mesh>
          )}
        </group>
      ))}
      <mesh position={[-3.13, -0.35, 0]} rotation={[0, 0, -0.45]} scale={[0.1, 0.38, 0.11]}>
        <coneGeometry args={[1, 1, 5]} />
        <meshStandardMaterial color="#75f1ff" emissive="#08a9f5" emissiveIntensity={1.4} metalness={0.72} roughness={0.2} />
      </mesh>

      <DragonWings nearWing={nearWing} farWing={farWing} />
      <CyberSpine />
      <EnergyParticles />
    </group>
  );
}

export function CyberDragon({ logoRef }: CyberDragonProps) {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [compact, setCompact] = useState(false);
  const layout = useRef<FlightLayout>({ curve: null });
  const pointer = useRef<PointerOffset>({ x: 0, y: 0 });

  useEffect(() => {
    setMounted(true);
    const hero = document.getElementById('home');
    const syncLayout = () => {
      const logo = logoRef.current?.getBoundingClientRect();
      const heroRect = hero?.getBoundingClientRect();
      if (!logo || !heroRect) return;

      const content = hero?.querySelector<HTMLElement>('.nexus-hud-hero__content');
      const contentRect = content?.getBoundingClientRect();
      const width = window.innerWidth;
      const isCompact = width < 760;
      setCompact(isCompact);

      const logoX = logo.left + logo.width / 2;
      const logoY = logo.top + logo.height / 2;
      const orbitX = logo.width / 2 + (isCompact ? 46 : 58);
      const orbitY = logo.height / 2 + 38;
      const top = heroRect.top + (isCompact ? 22 : 36);
      const bottom = isCompact
        ? heroRect.top + 60
        : Math.max(top + 110, heroRect.bottom - 74);
      const right = isCompact
        ? Math.max(width - 24, heroRect.left + 100)
        : Math.min(heroRect.right - 90, Math.max((contentRect?.right ?? width * 0.5) + 390, width * 0.72));
      const side = isCompact
        ? right - 18
        : Math.max((contentRect?.right ?? width * 0.42) + 180, right - 220);

      const points = [
        [logoX, logoY - orbitY],
        [logoX + orbitX * 0.78, logoY - orbitY * 0.64],
        [logoX + orbitX, logoY],
        [logoX + orbitX * 0.78, logoY + orbitY * 0.64],
        [logoX, logoY + orbitY],
        [logoX - orbitX * 0.78, logoY + orbitY * 0.64],
        [logoX - orbitX, logoY],
        [logoX - orbitX * 0.78, logoY - orbitY * 0.64],
        [logoX, logoY - orbitY],
        [logoX + orbitX * 0.58, top],
        [right - 54, top],
        [right, top + 38],
        [right, bottom - 34],
        [right - 30, bottom],
        [side, bottom],
        [side, top + 44],
        [side + 34, top],
        [logoX + orbitX * 0.58, top],
        [logoX, logoY - orbitY],
      ].map(([x, y]) => new Vector3(x, y, 0));

      layout.current.curve = new CatmullRomCurve3(points, true, 'centripetal');
    };

    syncLayout();
    const onPointerMove = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.current.y = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('resize', syncLayout, { passive: true });
    window.addEventListener('scroll', syncLayout, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const resizeObserver = hero && 'ResizeObserver' in window ? new ResizeObserver(syncLayout) : null;
    if (hero) resizeObserver?.observe(hero);
    const content = hero?.querySelector('.nexus-hud-hero__content');
    if (content) resizeObserver?.observe(content);

    if (!hero || !('IntersectionObserver' in window)) {
      setVisible(true);
    } else {
      const observer = new IntersectionObserver(
        ([entry]) => setVisible(entry.isIntersecting),
        { rootMargin: '80px 0px' }
      );
      observer.observe(hero);
      return () => {
        observer.disconnect();
        resizeObserver?.disconnect();
        window.removeEventListener('resize', syncLayout);
        window.removeEventListener('scroll', syncLayout);
        window.removeEventListener('pointermove', onPointerMove);
      };
    }

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('scroll', syncLayout);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [logoRef]);

  if (!mounted || !visible) return null;

  return createPortal(
    <div className="nexus-cyber-dragon" aria-hidden="true">
      <Canvas
        orthographic
        dpr={compact ? 0.9 : Math.min(window.devicePixelRatio || 1, 1.25)}
        frameloop={reducedMotion ? 'demand' : 'always'}
        camera={{ position: [0, 0, 20], zoom: compact ? 48 : 68, near: 0.1, far: 100 }}
        gl={{ alpha: true, antialias: !compact, depth: true, powerPreference: 'low-power', stencil: false }}
      >
        <DragonModel layout={layout} pointer={pointer} compact={compact} />
      </Canvas>
    </div>,
    document.body
  );
}