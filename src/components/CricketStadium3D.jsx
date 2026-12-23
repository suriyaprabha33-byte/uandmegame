import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { DEFAULT_FIELD_PLACEMENTS } from '../shared/cricketEngine.js';
import RealisticBatter from './RealisticBatter.jsx';

function SculptedCricketer({
  position = [0, 0, 0],
  rotationY = 0,
  jersey = '#0284c7',
  hasHelmet = false,
  isKeeper = false,
  isUmpire = false,
}) {
  const shirtColor = isUmpire ? '#f8fafc' : jersey;
  const pantsColor = isUmpire ? '#1e293b' : new THREE.Color(jersey).multiplyScalar(0.7).getStyle();
  const crouchY = isKeeper ? -0.18 : 0;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Sculpted Legs & Shoes */}
      {[-0.11, 0.11].map((lx, idx) => (
        <group key={idx} position={[lx, 0, 0]}>
          {/* Shoe */}
          <mesh position={[0, 0.04, 0.04]} castShadow>
            <capsuleGeometry args={[0.045, 0.14, 4, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
          </mesh>
          {/* Shin */}
          <mesh position={[0, 0.27, isKeeper ? 0.06 : 0]} rotation={[isKeeper ? -0.35 : 0, 0, 0]} castShadow>
            <capsuleGeometry args={[0.062, 0.30, 6, 10]} />
            <meshStandardMaterial color={isKeeper ? '#f8fafc' : pantsColor} roughness={0.68} />
          </mesh>
          {/* Thigh */}
          <mesh position={[0, 0.68 + crouchY * 0.5, isKeeper ? 0.04 : 0]} rotation={[isKeeper ? 0.45 : 0, 0, 0]} castShadow>
            <capsuleGeometry args={[0.078, 0.30, 6, 10]} />
            <meshStandardMaterial color={pantsColor} roughness={0.74} />
          </mesh>
        </group>
      ))}

      {/* Pelvis & Tapered Athletic Torso */}
      <mesh position={[0, 0.92 + crouchY, 0]} castShadow>
        <cylinderGeometry args={[0.145, 0.16, 0.18, 14]} />
        <meshStandardMaterial color={pantsColor} roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.21 + crouchY, 0]} castShadow>
        <cylinderGeometry args={[0.195, 0.145, 0.44, 16]} />
        <meshStandardMaterial color={shirtColor} roughness={0.68} />
      </mesh>

      {/* Arms (Upper arm + skin forearm + hand/glove) */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.22, 1.38 + crouchY, 0]} rotation={[isKeeper ? -0.45 : 0.1, 0, side * 0.16]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.18, 6, 10]} />
            <meshStandardMaterial color={shirtColor} roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.37, 0.04]} rotation={[-0.25, 0, 0]} castShadow>
            <capsuleGeometry args={[0.042, 0.18, 6, 10]} />
            <meshStandardMaterial color={isUmpire ? shirtColor : '#c98b63'} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.50, 0.08]} castShadow>
            <sphereGeometry args={[isKeeper ? 0.055 : 0.04, 10, 10]} />
            <meshStandardMaterial color={isKeeper ? '#f8fafc' : '#c98b63'} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Neck, Head & Cap/Helmet/Hat */}
      <mesh position={[0, 1.48 + crouchY, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.058, 0.10, 12]} />
        <meshStandardMaterial color="#c98b63" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.61 + crouchY, 0.01]} castShadow>
        <sphereGeometry args={[0.095, 14, 14]} />
        <meshStandardMaterial color="#c98b63" roughness={0.52} />
      </mesh>
      {hasHelmet ? (
        <mesh position={[0, 1.65 + crouchY, 0]} castShadow>
          <sphereGeometry args={[0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshStandardMaterial color="#0f172a" roughness={0.32} metalness={0.22} />
        </mesh>
      ) : isUmpire ? (
        <mesh position={[0, 1.69 + crouchY, 0]}>
          <cylinderGeometry args={[0.24, 0.25, 0.035, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.6} />
        </mesh>
      ) : (
        <mesh position={[0, 1.66 + crouchY, 0]}>
          <sphereGeometry args={[0.10, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
          <meshStandardMaterial color={jersey} roughness={0.65} />
        </mesh>
      )}
    </group>
  );
}

function Wickets({ zPos, broken = false }) {
  return (
    <group position={[0, 0, zPos]}>
      {[-0.105, 0, 0.105].map((x, i) => (
        <mesh
          key={i}
          position={[x, 0.36, 0]}
          rotation={broken ? [0.45 * (i - 1), 0, 0.3 * (i - 1)] : [0, 0, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.018, 0.018, 0.72, 8]} />
          <meshStandardMaterial color="#f6d878" roughness={0.4} />
        </mesh>
      ))}
      {!broken && (
        <>
          <mesh position={[-0.052, 0.73, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.095, 6]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
          <mesh position={[0.052, 0.73, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.095, 6]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        </>
      )}
    </group>
  );
}

function CrowdRing() {
  const meshRef = useRef();
  const count = 900;

  useEffect(() => {
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = ['#f6d878', '#38bdf8', '#ef4444', '#10b981', '#f8fafc', '#f59e0b'];

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 * 5;
      const tier = i % 3;
      const radius = 71 + tier * 2.8;
      const y = 3.2 + tier * 2.6 + Math.sin(i * 1.7) * 0.15;
      dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      dummy.scale.set(0.65, 0.9, 0.65);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
      color.set(palette[i % palette.length]);
      meshRef.current.setColorAt(i, color);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <boxGeometry args={[0.7, 0.85, 0.7]} />
      <meshStandardMaterial roughness={0.8} />
    </instancedMesh>
  );
}

function AnimatedBallAndField({
  ballEvent,
  cameraMode,
  battingJersey,
  bowlingJersey,
  scoreboardText,
  strikerLeftHanded = false,
}) {
  const ballRef = useRef();
  const bowlerRef = useRef();
  const animStartRef = useRef(0);
  const activeFielderRef = useRef();
  const { camera } = useThree();

  const keyframes = ballEvent?.ballKeyframes || [];
  const fielderAnim = ballEvent?.fielderAnimation;

  useEffect(() => {
    animStartRef.current = performance.now();
  }, [ballEvent?.seq]);

  const cameraTarget = useMemo(() => new THREE.Vector3(0, 1.2, 4), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(0, 8.5, -24), []);

  useFrame((_, delta) => {
    const elapsed = (performance.now() - animStartRef.current) / 1000;
    let bx = 0.35;
    let by = 2.0;
    let bz = -10.4;

    if (keyframes.length >= 2) {
      const lastKf = keyframes[keyframes.length - 1];
      if (elapsed <= lastKf.t) {
        // Interpolate along keyframes
        for (let i = 0; i < keyframes.length - 1; i++) {
          const a = keyframes[i];
          const b = keyframes[i + 1];
          if (elapsed >= a.t && elapsed <= b.t) {
            const span = Math.max(0.001, b.t - a.t);
            const alpha = (elapsed - a.t) / span;
            bx = THREE.MathUtils.lerp(a.x, b.x, alpha);
            by = THREE.MathUtils.lerp(a.y, b.y, alpha);
            bz = THREE.MathUtils.lerp(a.z, b.z, alpha);
            break;
          }
        }
      } else {
        bx = lastKf.x;
        by = lastKf.y;
        bz = lastKf.z;
      }
    }

    if (ballRef.current) {
      ballRef.current.position.set(bx, Math.max(0.09, by), bz);
      ballRef.current.rotation.x += delta * 14;
    }

    if (bowlerRef.current) {
      const runUp = keyframes.length ? Math.min(1, elapsed / 0.35) : 0;
      bowlerRef.current.position.z = THREE.MathUtils.lerp(-14.2, -10.4, runUp);
    }

    if (activeFielderRef.current && fielderAnim) {
      const fProgress = Math.min(1, Math.max(0, elapsed / Math.max(0.5, fielderAnim.tIntercept)));
      activeFielderRef.current.position.x = THREE.MathUtils.lerp(
        fielderAnim.from.x,
        fielderAnim.to.x,
        fProgress
      );
      activeFielderRef.current.position.z = THREE.MathUtils.lerp(
        fielderAnim.from.z,
        fielderAnim.to.z,
        fProgress
      );
    }

    // Broadcast camera transitions
    if (cameraMode === 'batter') {
      desiredCamPos.set(0.65, 2.25, 13.6);
      cameraTarget.set(bx * 0.25, Math.max(0.85, by * 0.45), Math.min(8.5, bz));
    } else if (cameraMode === 'aerial') {
      desiredCamPos.set(0, 56, 48);
      cameraTarget.set(bx * 0.3, 0, bz * 0.3);
    } else {
      // Broadcast TV camera
      const trackZ = keyframes.length && elapsed < 3.6 ? bz * 0.28 : 4;
      desiredCamPos.set(bx * 0.18, 9.5, -24.5);
      cameraTarget.set(bx * 0.45, 1.1, trackZ);
    }

    camera.position.lerp(desiredCamPos, Math.min(1, delta * 3.5));
    camera.lookAt(cameraTarget);
  });

  const isBowled = ballEvent?.wicket?.kind === 'BOWLED' && (performance.now() - animStartRef.current) > 450;

  return (
    <>
      {/* Ground & Turf */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[70, 72]} />
        <meshStandardMaterial color="#14532d" roughness={0.88} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <circleGeometry args={[48, 64]} />
        <meshStandardMaterial color="#166534" roughness={0.86} />
      </mesh>
      {/* 30-yard circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[27.2, 27.45, 64]} />
        <meshBasicMaterial color="#e2e8f0" opacity={0.55} transparent />
      </mesh>
      {/* Boundary rope (64m) */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.16, 0]}>
        <torusGeometry args={[64, 0.28, 8, 96]} />
        <meshStandardMaterial color="#d4af37" emissive="#9e7d19" emissiveIntensity={0.35} />
      </mesh>

      {/* Pitch & Crease markings */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[3.05, 22.5]} />
        <meshStandardMaterial color="#caa878" roughness={0.94} />
      </mesh>
      {[-10.06, -8.84, 8.84, 10.06].map((zLine, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, zLine]}>
          <planeGeometry args={[3.05, 0.06]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
      ))}

      {/* Wickets */}
      <Wickets zPos={-10.06} broken={false} />
      <Wickets zPos={10.06} broken={isBowled} />

      {/* Striker & Non-Striker (Rigged Realistic 3D Human Batters) */}
      <Suspense fallback={null}>
        <RealisticBatter
          position={[0, 0, 8.85]}
          rotationY={Math.PI}
          jerseyColor={battingJersey}
          ballEvent={ballEvent}
          isStriker
          isLeftHanded={strikerLeftHanded}
        />
        <RealisticBatter
          position={[-1.0, 0, -8.85]}
          rotationY={0}
          jerseyColor={battingJersey}
          isStriker={false}
        />
      </Suspense>

      <SculptedCricketer
        position={[0, 0, 12.6]}
        rotationY={Math.PI}
        jersey={bowlingJersey}
        isKeeper
        hasHelmet
      />
      <group ref={bowlerRef} position={[0.4, 0, -13.2]}>
        <SculptedCricketer position={[0, 0, 0]} rotationY={0} jersey={bowlingJersey} />
      </group>
      <SculptedCricketer position={[0, 0, -12.6]} rotationY={0} isUmpire />
      <SculptedCricketer position={[-14, 0, 8.85]} rotationY={Math.PI / 2} isUmpire />

      {/* 9 AI Fielders */}
      {DEFAULT_FIELD_PLACEMENTS.map((f) => {
        const isMover = fielderAnim?.slotId === f.id;
        return (
          <group
            key={f.id}
            ref={isMover ? activeFielderRef : undefined}
            position={[f.x, 0, f.z]}
          >
            <SculptedCricketer
              position={[0, 0, 0]}
              rotationY={Math.atan2(-f.x, -f.z)}
              jersey={bowlingJersey}
            />
          </group>
        );
      })}

      {/* Cricket Ball */}
      <mesh ref={ballRef} position={[0.35, 2.0, -10.4]} castShadow>
        <sphereGeometry args={[0.11, 14, 14]} />
        <meshStandardMaterial color="#dc2626" roughness={0.35} metalness={0.1} />
      </mesh>

      {/* Team Dugouts */}
      {[-18, 18].map((dx, i) => (
        <group key={i} position={[dx, 0, 68]}>
          <mesh position={[0, 1.3, 0]}>
            <boxGeometry args={[7, 2.6, 2.4]} />
            <meshStandardMaterial color={i === 0 ? '#0f172a' : '#1e293b'} />
          </mesh>
          <mesh position={[0, 2.7, -0.3]}>
            <boxGeometry args={[7.4, 0.2, 3.0]} />
            <meshStandardMaterial color="#d4af37" />
          </mesh>
        </group>
      ))}

      {/* Stadium Bowl & Audience */}
      <mesh position={[0, 6.5, 0]}>
        <cylinderGeometry args={[78, 70, 13, 64, 1, true]} />
        <meshStandardMaterial color="#0f172a" side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 13, 0]}>
        <torusGeometry args={[77.5, 0.45, 8, 72]} />
        <meshBasicMaterial color="#d4af37" />
      </mesh>
      <CrowdRing />

      {/* Giant Stadium Scoreboard */}
      <group position={[0, 18, -77]}>
        <mesh>
          <boxGeometry args={[28, 8.5, 1.2]} />
          <meshStandardMaterial color="#070b14" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.05]}>
          <boxGeometry args={[28.8, 9.2, 0.8]} />
          <meshStandardMaterial color="#d4af37" />
        </mesh>
        <Text
          position={[0, 0.4, 0.72]}
          fontSize={2.1}
          color="#f6d878"
          anchorX="center"
          anchorY="middle"
          maxWidth={25}
        >
          {scoreboardText}
        </Text>
      </group>

      {/* 4 Floodlight Towers */}
      {[
        [58, 58],
        [-58, 58],
        [58, -58],
        [-58, -58],
      ].map(([fx, fz], idx) => (
        <group
          key={idx}
          position={[fx, 0, fz]}
          rotation={[0, Math.atan2(-fx, -fz), 0]}
        >
          <mesh position={[0, 19, 0]}>
            <cylinderGeometry args={[0.6, 1.0, 38, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.7} />
          </mesh>
          <mesh position={[0, 38.5, 0]}>
            <boxGeometry args={[8.5, 3.2, 0.8]} />
            <meshBasicMaterial color="#fffbeb" />
          </mesh>
        </group>
      ))}
    </>
  );
}

export default function CricketStadium3D({
  ballEvent,
  cameraMode = 'broadcast',
  graphicsQuality = 'high',
  battingJersey = '#1254c4',
  bowlingJersey = '#f59e0b',
  scoreboardText = 'CRICKET AUCTION ARENA',
  strikerLeftHanded = false,
}) {
  const high = graphicsQuality === 'high';
  return (
    <div className="w-full h-full">
      <Canvas
        shadows={high}
        dpr={high ? [1, 2] : [1, 1.25]}
        camera={{ position: [0, 9.5, -24.5], fov: 46, near: 0.35, far: 300 }}
        gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      >
        <color attach="background" args={['#060a14']} />
        <fog attach="fog" args={['#060a14', 85, 195]} />
        <hemisphereLight args={['#dbeafe', '#14532d', 0.45]} />
        <ambientLight intensity={0.45} />
        <directionalLight
          position={[28, 44, 24]}
          intensity={1.75}
          color="#fff7ed"
          castShadow={high}
          shadow-bias={-0.0004}
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-22}
          shadow-camera-right={22}
          shadow-camera-top={22}
          shadow-camera-bottom={-22}
        />
        <directionalLight position={[-18, 16, 22]} intensity={0.55} color="#bae6fd" />
        <pointLight position={[-35, 32, -35]} intensity={0.85} color="#38bdf8" />
        <AnimatedBallAndField
          ballEvent={ballEvent}
          cameraMode={cameraMode}
          battingJersey={battingJersey}
          bowlingJersey={bowlingJersey}
          scoreboardText={scoreboardText}
          strikerLeftHanded={strikerLeftHanded}
        />
      </Canvas>
    </div>
  );
}
