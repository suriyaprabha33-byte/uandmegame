import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function StadiumBowl() {
  const groupRef = useRef();

  const floodlightPositions = useMemo(() => {
    const angles = [Math.PI * 0.22, Math.PI * 0.78, Math.PI * 1.22, Math.PI * 1.78];
    return angles.map((a) => [Math.cos(a) * 52, 0, Math.sin(a) * 52, a]);
  }, []);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.06;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Lush turf outfield */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[46, 64]} />
        <meshStandardMaterial color="#14532d" roughness={0.85} />
      </mesh>
      {/* Inner circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 0]}>
        <ringGeometry args={[18.8, 19, 64]} />
        <meshBasicMaterial color="#e2e8f0" opacity={0.45} transparent />
      </mesh>
      {/* Boundary rope */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.12, 0]}>
        <torusGeometry args={[41, 0.24, 8, 72]} />
        <meshStandardMaterial color="#d4af37" emissive="#785b12" emissiveIntensity={0.35} />
      </mesh>
      {/* Central pitch */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[3.1, 18]} />
        <meshStandardMaterial color="#c2a378" roughness={0.92} />
      </mesh>

      {/* Stadium tiers */}
      <mesh position={[0, 5.5, 0]}>
        <cylinderGeometry args={[52, 46, 11, 48, 1, true]} />
        <meshStandardMaterial color="#0f172a" side={THREE.DoubleSide} roughness={0.75} />
      </mesh>
      <mesh position={[0, 12.2, 0]}>
        <cylinderGeometry args={[56, 52, 4.5, 48, 1, true]} />
        <meshStandardMaterial color="#1e293b" side={THREE.DoubleSide} roughness={0.65} />
      </mesh>
      {/* Gold stadium LED ribbon */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 10.6, 0]}>
        <torusGeometry args={[51.5, 0.32, 8, 64]} />
        <meshBasicMaterial color="#f6d878" />
      </mesh>

      {/* 4 Floodlight towers */}
      {floodlightPositions.map(([x, y, z, angle], idx) => (
        <group key={idx} position={[x, y, z]} rotation={[0, -angle + Math.PI / 2, 0]}>
          <mesh position={[0, 14, 0]}>
            <cylinderGeometry args={[0.45, 0.8, 28, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 28.5, 0]}>
            <boxGeometry args={[6.4, 2.6, 0.7]} />
            <meshBasicMaterial color="#fffbeb" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function StadiumBackdrop3D() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 24, 58], fov: 46, near: 0.5, far: 250 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#060a14']} />
        <fog attach="fog" args={['#060a14', 45, 135]} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[25, 42, 20]} intensity={1.4} color="#fef3c7" />
        <pointLight position={[-30, 28, -30]} intensity={1.1} color="#38bdf8" />
        <StadiumBowl />
      </Canvas>
      <div className="absolute inset-0 bg-gradient-to-b from-[#070b14]/70 via-[#070b14]/50 to-[#070b14]/95" />
    </div>
  );
}
