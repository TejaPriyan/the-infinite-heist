import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import {
  FACILITY_ROOMS,
  FACILITY_WALLS,
  PlayerStance,
} from '@infinite-heist/shared';
import { useGameStore } from '../store/useGameStore.js';
import { soundEngine } from '../audio/soundEngine.js';

function ActiveGameplayController() {
  const sendPlayerInput = useGameStore((s) => s.sendPlayerInput);
  const world = useGameStore((s) => s.world);
  const playerId = useGameStore((s) => s.playerId);
  const settings = useGameStore((s) => s.settings);
  const togglePause = useGameStore((s) => s.togglePause);

  const keys = useRef<Record<string, boolean>>({});
  const stanceRef = useRef<PlayerStance>('STAND');
  const flashlightRef = useRef<boolean>(true);
  const interactPulseRef = useRef<boolean>(false);
  const pingPulseRef = useRef<boolean>(false);
  const seqRef = useRef<number>(0);
  const yawRef = useRef<number>(Math.PI);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      const code = e.code;
      keys.current[code] = true;

      if (code === 'KeyC' || code === 'ControlLeft') {
        stanceRef.current = stanceRef.current === 'CROUCH' ? 'STAND' : 'CROUCH';
      }
      if (code === 'KeyF') {
        flashlightRef.current = !flashlightRef.current;
      }
      if (code === 'KeyE') {
        interactPulseRef.current = true;
        soundEngine.playDoorSound();
      }
      if (code === 'KeyG') {
        pingPulseRef.current = true;
      }
      if (code === 'Escape') {
        togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (e.buttons === 1 || document.pointerLockElement) {
        yawRef.current -= e.movementX * 0.003 * settings.mouseSensitivity;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [settings.mouseSensitivity, togglePause]);

  useFrame(({ camera }, dt) => {
    if (!world || world.status !== 'ACTIVE') return;

    let moveX = 0;
    let moveZ = 0;
    if (keys.current['KeyW'] || keys.current['ArrowUp']) moveZ -= 1;
    if (keys.current['KeyS'] || keys.current['ArrowDown']) moveZ += 1;
    if (keys.current['KeyA'] || keys.current['ArrowLeft']) moveX -= 1;
    if (keys.current['KeyD'] || keys.current['ArrowRight']) moveX += 1;

    if (keys.current['ShiftLeft'] || keys.current['ShiftRight']) {
      stanceRef.current = 'SPRINT';
    } else if (stanceRef.current === 'SPRINT') {
      stanceRef.current = 'STAND';
    }

    if (moveX !== 0 || moveZ !== 0) {
      yawRef.current = Math.atan2(moveX, moveZ);
    }

    sendPlayerInput({
      seq: ++seqRef.current,
      moveX,
      moveZ,
      rotation: yawRef.current,
      stance: stanceRef.current,
      flashlightOn: flashlightRef.current,
      interact: interactPulseRef.current,
      ping: pingPulseRef.current,
      dt: Math.min(dt, 0.1),
    });

    interactPulseRef.current = false;
    pingPulseRef.current = false;

    const me = world.players[playerId];
    if (me) {
      if (settings.firstPersonCamera) {
        const eyeHeight = me.stance === 'CROUCH' ? 1.1 : 1.7;
        camera.position.lerp(
          new THREE.Vector3(me.position.x, eyeHeight, me.position.z),
          0.35
        );
        camera.lookAt(
          me.position.x + Math.sin(me.rotation) * 6,
          eyeHeight - 0.2,
          me.position.z + Math.cos(me.rotation) * 6
        );
      } else {
        const targetCam = new THREE.Vector3(
          me.position.x,
          19,
          me.position.z + 13
        );
        camera.position.lerp(targetCam, 0.15);
        camera.lookAt(me.position.x, 0.5, me.position.z);
      }
    }
  });

  return null;
}

function MenuOrbitCamera() {
  useFrame(({ camera, clock }) => {
    const t = clock.getElapsedTime() * 0.18;
    camera.position.set(Math.sin(t) * 34, 28, Math.cos(t) * 34);
    camera.lookAt(0, 0, -4);
  });
  return null;
}

export function FacilityScene({ isMenuPreview = false }: { isMenuPreview?: boolean }) {
  const world = useGameStore((s) => s.world);
  const reducedEffects = useGameStore((s) => s.settings.reducedEffects);

  return (
    <Canvas shadows={!reducedEffects} style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
      <PerspectiveCamera makeDefault position={[0, 24, 28]} fov={50} />
      <color attach="background" args={['#06090e']} />
      <fog attach="fog" args={['#06090e', 22, 68]} />

      <ambientLight intensity={0.45} />
      <directionalLight
        position={[18, 36, 16]}
        intensity={0.85}
        castShadow={!reducedEffects}
      />

      {isMenuPreview ? <MenuOrbitCamera /> : <ActiveGameplayController />}

      {/* Facility Rooms */}
      {Object.values(FACILITY_ROOMS).map((room) => {
        const width = room.bounds.maxX - room.bounds.minX;
        const depth = room.bounds.maxZ - room.bounds.minZ;
        const lightMode = world?.roomLighting[room.id] ?? room.lightingMode;
        const pointColor =
          lightMode === 'EMERGENCY'
            ? '#ff2244'
            : lightMode === 'DIM'
              ? '#24405c'
              : '#00d8ff';

        return (
          <group key={room.id}>
            <mesh
              position={[room.center.x, -0.1, room.center.z]}
              receiveShadow={!reducedEffects}
            >
              <boxGeometry args={[width, 0.2, depth]} />
              <meshStandardMaterial
                color={room.color}
                metalness={0.4}
                roughness={0.5}
              />
            </mesh>
            <pointLight
              position={[room.center.x, 4.5, room.center.z]}
              intensity={lightMode === 'DIM' ? 0.35 : 0.9}
              distance={18}
              color={pointColor}
            />
          </group>
        );
      })}

      {/* Architectural Walls */}
      {FACILITY_WALLS.map((w) => {
        const width = w.maxX - w.minX;
        const depth = w.maxZ - w.minZ;
        const cx = (w.minX + w.maxX) / 2;
        const cz = (w.minZ + w.maxZ) / 2;
        return (
          <mesh key={w.id} position={[cx, 1.6, cz]} castShadow={!reducedEffects}>
            <boxGeometry args={[width, 3.2, depth]} />
            <meshStandardMaterial color="#1c2636" metalness={0.5} roughness={0.4} />
          </mesh>
        );
      })}

      {/* Doors */}
      {(world?.doors ?? []).map((door) => {
        const isOpen = door.state === 'OPEN';
        const doorColor =
          door.state === 'LOCKED'
            ? '#ff2a55'
            : door.state === 'OPEN'
              ? '#00ff9d'
              : '#00f0ff';
        return (
          <group key={door.id} position={[door.position.x, isOpen ? -1.3 : 1.4, door.position.z]}>
            <mesh>
              <boxGeometry args={[door.size.width, 2.8, door.size.depth]} />
              <meshStandardMaterial
                color={doorColor}
                transparent
                opacity={isOpen ? 0.25 : 0.85}
                emissive={doorColor}
                emissiveIntensity={0.3}
              />
            </mesh>
          </group>
        );
      })}

      {/* Interactables & Echo Core */}
      {(world?.interactables ?? []).map((obj) => {
        if (obj.completed && obj.type !== 'EXTRACTION_BEACON') return null;
        const color =
          obj.type === 'ECHO_CORE'
            ? '#ff00aa'
            : obj.type === 'KEYCARD'
              ? '#ffae00'
              : '#00ff9d';
        return (
          <group key={obj.id} position={[obj.position.x, 1.0, obj.position.z]}>
            <mesh>
              <octahedronGeometry args={[0.75, 1]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.75}
                wireframe={obj.type === 'ECHO_CORE'}
              />
            </mesh>
            {!isMenuPreview && (
              <Html position={[0, 1.5, 0]} center>
                <div
                  style={{
                    background: 'rgba(5,12,20,0.85)',
                    border: `1px solid ${color}`,
                    color: '#fff',
                    padding: '2px 6px',
                    borderRadius: 4,
                    fontSize: 11,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {obj.label} {obj.progress > 0 ? `(${Math.round(obj.progress)}%)` : '[E]'}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Guards & Vision Cones */}
      {(world?.guards ?? []).map((guard) => {
        const coneColor =
          guard.state === 'PURSUE'
            ? '#ff2a55'
            : guard.state === 'SUSPICIOUS' || guard.state === 'INVESTIGATE'
              ? '#ffae00'
              : '#00f0ff';
        return (
          <group key={guard.id} position={[guard.position.x, 0, guard.position.z]}>
            <mesh position={[0, 1.1, 0]}>
              <capsuleGeometry args={[0.45, 1.1, 8, 16]} />
              <meshStandardMaterial color="#ff3355" emissive="#550011" />
            </mesh>
            {/* Vision cone on floor */}
            <mesh
              position={[Math.sin(guard.rotation) * 5, 0.15, Math.cos(guard.rotation) * 5]}
              rotation={[Math.PI / 2, 0, -guard.rotation]}
            >
              <coneGeometry args={[3.5, 10, 16]} />
              <meshBasicMaterial color={coneColor} transparent opacity={0.18} />
            </mesh>
            {!isMenuPreview && (
              <Html position={[0, 2.5, 0]} center>
                <div
                  style={{
                    fontSize: 11,
                    color: coneColor,
                    fontWeight: 700,
                    background: 'rgba(0,0,0,0.75)',
                    padding: '2px 5px',
                    borderRadius: 4,
                  }}
                >
                  {guard.name} [{guard.state}] {Math.round(guard.awareness)}%
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Players */}
      {Object.values(world?.players ?? {}).map((p) => {
        const heightScale = p.stance === 'CROUCH' ? 0.65 : 1.0;
        return (
          <group key={p.id} position={[p.position.x, 0, p.position.z]}>
            <mesh position={[0, 1.0 * heightScale, 0]} scale={[1, heightScale, 1]}>
              <capsuleGeometry args={[0.45, 1.0, 8, 16]} />
              <meshStandardMaterial
                color={p.color}
                emissive={p.color}
                emissiveIntensity={0.35}
              />
            </mesh>
            {p.flashlightOn && (
              <spotLight
                position={[0, 1.4, 0]}
                angle={0.55}
                penumbra={0.4}
                intensity={2.2}
                distance={14}
                color="#e0faff"
              />
            )}
            <Html position={[0, 2.4, 0]} center>
              <div
                style={{
                  fontSize: 11,
                  color: p.color,
                  background: 'rgba(4,10,18,0.85)',
                  padding: '2px 6px',
                  borderRadius: 4,
                  border: `1px solid ${p.color}`,
                  whiteSpace: 'nowrap',
                }}
              >
                {p.codename} {p.carryingEchoCore ? '[CORE]' : ''}
              </div>
            </Html>
          </group>
        );
      })}
    </Canvas>
  );
}
