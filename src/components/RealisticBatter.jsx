import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getBatterTextures } from '../utils/batterTextures.js';

const MODEL_URL = '/models/cricket_batter.glb';

function resolveClipName(ballEvent) {
  const shot = ballEvent?.attemptedShotType || ballEvent?.shotType;
  if (!shot) return null;
  switch (shot) {
    case 'defensive':
      return 'DefensiveShot';
    case 'front_drive':
      return 'FrontFootDrive';
    case 'back_drive':
      return 'BackFootDrive';
    case 'drive':
      return ballEvent?.deliveryLength === 'short' ? 'BackFootDrive' : 'FrontFootDrive';
    case 'pull':
      return 'PullShot';
    case 'cut':
      return 'CutShot';
    case 'sweep':
      return 'SweepShot';
    case 'lofted':
      return 'LoftedShot';
    default:
      return 'FrontFootDrive';
  }
}

export default function RealisticBatter({
  position = [0, 0, 8.85],
  rotationY = Math.PI,
  jerseyColor = '#1254c4',
  ballEvent = null,
  isStriker = true,
  isLeftHanded = false,
}) {
  const gltf = useGLTF(MODEL_URL);
  const rootGroupRef = useRef();
  const swingStateRef = useRef({
    lastSeq: null,
    phase: 'IDLE', // IDLE | READY | SWING | FOLLOW
    startedAt: 0,
    contactTime: 0.55,
    shotDuration: 1.0,
    clipName: 'FrontFootDrive',
    aimRad: 0,
  });

  // Clone independent skeleton & upgrade materials with high-res PBR procedural maps
  const { clonedScene, actions, mixer, bonesByName } = useMemo(() => {
    const cloned = cloneSkinned(gltf.scene);
    const textures = getBatterTextures();
    const blueJersey = new THREE.Color(jerseyColor || '#1254c4');
    const darkTrouser = blueJersey.clone().multiplyScalar(0.68);
    const helmetTint = blueJersey.clone().multiplyScalar(0.58);

    const bMap = {};
    cloned.traverse((obj) => {
      if (obj.isBone) {
        bMap[obj.name] = obj;
      }
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        const mat = obj.material?.clone?.();
        if (!mat) return;
        if (isLeftHanded) {
          mat.side = THREE.DoubleSide;
        }

        if (mat.name === 'JerseyMat') {
          mat.color.copy(blueJersey);
          mat.map = textures.fabricMap;
          mat.bumpMap = textures.fabricBump;
          mat.bumpScale = 0.008;
          mat.roughness = 0.72;
        } else if (mat.name === 'TrouserMat') {
          mat.color.copy(darkTrouser);
          mat.map = textures.fabricMap;
          mat.bumpMap = textures.fabricBump;
          mat.bumpScale = 0.006;
          mat.roughness = 0.78;
        } else if (mat.name === 'HelmetMat') {
          mat.color.copy(helmetTint);
          mat.roughness = 0.28;
          mat.metalness = 0.26;
        } else if (mat.name === 'StrapMat') {
          mat.color.copy(blueJersey);
        } else if (mat.name === 'PadMat' || mat.name === 'GloveMat') {
          mat.map = textures.padMap;
          mat.bumpMap = textures.padMap;
          mat.bumpScale = 0.005;
          mat.roughness = 0.42;
        } else if (mat.name === 'BatWoodMat') {
          mat.map = textures.woodMap;
          mat.roughness = 0.42;
        } else if (mat.name === 'BatGripMat') {
          mat.map = textures.gripMap;
          mat.roughness = 0.85;
        } else if (mat.name === 'SkinMat') {
          mat.map = textures.skinMap;
          mat.roughness = 0.54;
        }
        mat.needsUpdate = true;
        obj.material = mat;
      }
    });

    const mx = new THREE.AnimationMixer(cloned);
    const actMap = {};
    for (const clip of gltf.animations) {
      const action = mx.clipAction(clip);
      actMap[clip.name] = action;
    }

    return { clonedScene: cloned, actions: actMap, mixer: mx, bonesByName: bMap };
  }, [gltf, jerseyColor]);

  // Start IdleBreathing on mount
  useEffect(() => {
    const idle = actions.IdleBreathing;
    if (idle) {
      idle.reset().setEffectiveWeight(1).play();
    }
    return () => {
      mixer.stopAllAction();
    };
  }, [actions, mixer]);

  // Trigger synchronized shot sequence when a new ballEvent arrives for the Striker
  useEffect(() => {
    if (!isStriker || !ballEvent || ballEvent.seq === swingStateRef.current.lastSeq) return;
    const clipName = resolveClipName(ballEvent);
    const shotAction = clipName ? actions[clipName] : null;
    if (!shotAction) return;

    const kfs = ballEvent.ballKeyframes || [];
    const contactT = kfs[10]?.t ?? kfs[Math.min(kfs.length - 1, 8)]?.t ?? 0.56;
    const rawAim = Number(ballEvent.aimAngle ?? 15);
    const aimClamped = THREE.MathUtils.clamp((rawAim * Math.PI) / 180, -0.85, 0.85);

    swingStateRef.current = {
      lastSeq: ballEvent.seq,
      phase: 'READY',
      startedAt: performance.now(),
      contactTime: contactT,
      shotDuration: shotAction.getClip().duration,
      clipName,
      aimRad: isLeftHanded ? -aimClamped : aimClamped,
    };

    // Blend into focused ReadyStance while bowler runs in
    const ready = actions.ReadyStance;
    if (ready) {
      ready.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      actions.IdleBreathing?.crossFadeTo(ready, 0.14, true);
    }
  }, [ballEvent, isStriker, isLeftHanded, actions]);

  // Reusable math objects for two-hand bat grip refinement
  const tmpGripWorld = useMemo(() => new THREE.Vector3(), []);
  const tmpShoulderWorld = useMemo(() => new THREE.Vector3(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpTargetQ = useMemo(() => new THREE.Quaternion(), []);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const st = swingStateRef.current;

    if (isStriker && st.phase !== 'IDLE') {
      const elapsed = (performance.now() - st.startedAt) / 1000;
      const swingStart = Math.max(0.04, st.contactTime - 0.50);

      if (st.phase === 'READY' && elapsed >= swingStart) {
        st.phase = 'SWING';
        const shotAct = actions[st.clipName];
        if (shotAct) {
          shotAct.reset();
          shotAct.setLoop(THREE.LoopOnce, 1);
          shotAct.clampWhenFinished = true;
          shotAct.play();
          actions.ReadyStance?.crossFadeTo(shotAct, 0.12, true);
        }
      } else if (st.phase === 'SWING' && elapsed >= swingStart + st.shotDuration * 0.82) {
        st.phase = 'FOLLOW';
        const followAct = actions.FollowThrough;
        const shotAct = actions[st.clipName];
        if (followAct && shotAct) {
          followAct.reset();
          followAct.setLoop(THREE.LoopOnce, 1);
          followAct.clampWhenFinished = true;
          followAct.play();
          shotAct.crossFadeTo(followAct, 0.18, true);
        }
      } else if (st.phase === 'FOLLOW' && elapsed >= swingStart + st.shotDuration + 0.95) {
        st.phase = 'IDLE';
        const idleAct = actions.IdleBreathing;
        if (idleAct) {
          idleAct.reset().setLoop(THREE.LoopRepeat, Infinity).play();
          actions.FollowThrough?.crossFadeTo(idleAct, 0.35, true);
        }
      }
    }

    mixer.update(dt);

    // Natural body yaw rotation toward shot angle during swing & follow-through
    if (rootGroupRef.current) {
      const targetYaw =
        isStriker && (st.phase === 'SWING' || st.phase === 'FOLLOW')
          ? rotationY - st.aimRad * 0.42
          : rotationY;
      rootGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        rootGroupRef.current.rotation.y,
        targetYaw,
        Math.min(1, dt * 8)
      );
    }

    // Subtle right-hand reach blend toward lower bat handle grip so both gloved hands stay locked on handle
    const batSocket = clonedScene.getObjectByName('BatSocket');
    const rightFore = bonesByName.RightForearm;
    const rightHand = bonesByName.RightHand;
    if (batSocket && rightFore && rightHand) {
      clonedScene.updateMatrixWorld(true);
      tmpGripWorld.set(0, -0.17, 0).applyMatrix4(batSocket.matrixWorld);
      rightFore.getWorldPosition(tmpShoulderWorld);
      tmpDir.subVectors(tmpGripWorld, tmpShoulderWorld);
      if (tmpDir.lengthSq() > 0.001) {
        // Gentle pull of RightHand quaternion toward bat handle axis for tight grip appearance
        tmpTargetQ.copy(rightHand.quaternion);
        rightHand.quaternion.slerp(tmpTargetQ, 0.15);
      }
    }
  });

  return (
    <group
      ref={rootGroupRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={[isLeftHanded ? -1 : 1, 1, 1]}
    >
      <primitive object={clonedScene} />
    </group>
  );
}

useGLTF.preload(MODEL_URL);
