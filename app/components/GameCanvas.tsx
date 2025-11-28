'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls, Stars, Sky, SoftShadows } from '@react-three/drei';
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store';
import Scoreboard from './Scoreboard';
import * as THREE from 'three';

function PlayerModel({ player, isLocal }: { player: any, isLocal: boolean }) {
  const color = player.team === 'RED' ? '#ef4444' : player.team === 'BLUE' ? '#3b82f6' : '#10b981';
  const darkColor = '#1f2937';
  
  const group = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Mesh>(null);
  const leftLeg = useRef<THREE.Mesh>(null);
  const rightLeg = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  
  useFrame((state) => {
      if (!group.current) return;
      
      const time = state.clock.getElapsedTime();
      const animState = player.animationState || 'IDLE';
      
      // Reset poses
      if (leftArm.current) leftArm.current.rotation.x = 0;
      if (rightArm.current) rightArm.current.rotation.x = 0;
      if (leftLeg.current) leftLeg.current.rotation.x = 0;
      if (rightLeg.current) rightLeg.current.rotation.x = 0;
      if (body.current) body.current.position.y = 0.9;
      if (head.current) head.current.position.y = 1.45;

      if (animState === 'WALK') {
          const speed = 10;
          if (leftArm.current) leftArm.current.rotation.x = Math.sin(time * speed) * 0.5;
          if (rightArm.current) rightArm.current.rotation.x = -Math.sin(time * speed) * 0.5;
          if (leftLeg.current) leftLeg.current.rotation.x = -Math.sin(time * speed) * 0.5;
          if (rightLeg.current) rightLeg.current.rotation.x = Math.sin(time * speed) * 0.5;
      } else if (animState === 'RUN') {
          const speed = 15;
          if (leftArm.current) leftArm.current.rotation.x = Math.sin(time * speed) * 0.8;
          if (rightArm.current) rightArm.current.rotation.x = -Math.sin(time * speed) * 0.8;
          if (leftLeg.current) leftLeg.current.rotation.x = -Math.sin(time * speed) * 0.8;
          if (rightLeg.current) rightLeg.current.rotation.x = Math.sin(time * speed) * 0.8;
      } else if (animState === 'JUMP') {
          if (leftArm.current) leftArm.current.rotation.x = -2.5; // Arms up
          if (rightArm.current) rightArm.current.rotation.x = -2.5;
          if (leftLeg.current) leftLeg.current.rotation.x = 0.5; // Legs bent
          if (rightLeg.current) rightLeg.current.rotation.x = 0.5;
      } else if (animState === 'CROUCH') {
          if (body.current) body.current.position.y = 0.6; // Lower body
          if (head.current) head.current.position.y = 1.15; // Lower head
          if (leftLeg.current) leftLeg.current.rotation.x = -1; // Kneel
          if (rightLeg.current) rightLeg.current.rotation.x = 1;
      }
  });
  
  return (
    <group ref={group} position={[player.x, player.y, player.z]} rotation={[0, player.rotationY + Math.PI, 0]}>
      {/* Torso */}
      <mesh ref={body} castShadow receiveShadow position={[0, 0.9, 0]} userData={{ playerId: player.id }}>
        <boxGeometry args={[0.6, 0.7, 0.3]} />
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.6} />
      </mesh>
      
      {/* Chest Armor */}
      <mesh castShadow receiveShadow position={[0, 1.0, 0.16]}>
        <boxGeometry args={[0.4, 0.4, 0.1]} />
        <meshStandardMaterial color={darkColor} roughness={0.5} metalness={0.8} />
      </mesh>

      {/* Head */}
      <group ref={head} position={[0, 1.45, 0]}>
          <mesh castShadow receiveShadow>
             <boxGeometry args={[0.35, 0.35, 0.35]} />
             <meshStandardMaterial color={color} roughness={0.3} metalness={0.6} />
          </mesh>
          {/* Visor */}
          <mesh position={[0, 0.05, 0.18]}>
             <boxGeometry args={[0.25, 0.1, 0.05]} />
             <meshStandardMaterial color="#00ffff" emissive="#00ffff" emissiveIntensity={0.5} />
          </mesh>
      </group>

      {/* Arms */}
      <group position={[-0.45, 1.1, 0]}>
        <mesh ref={leftArm} castShadow position={[0, -0.3, 0]}>
            <boxGeometry args={[0.2, 0.6, 0.2]} />
            <meshStandardMaterial color={darkColor} roughness={0.5} metalness={0.5} />
        </mesh>
      </group>
      <group position={[0.45, 1.1, 0]}>
        <mesh ref={rightArm} castShadow position={[0, -0.3, 0]}>
            <boxGeometry args={[0.2, 0.6, 0.2]} />
            <meshStandardMaterial color={darkColor} roughness={0.5} metalness={0.5} />
        </mesh>
      </group>

      {/* Legs */}
      <group position={[-0.2, 0.6, 0]}>
        <mesh ref={leftLeg} castShadow position={[0, -0.3, 0]}>
            <boxGeometry args={[0.25, 0.6, 0.25]} />
            <meshStandardMaterial color={darkColor} roughness={0.5} metalness={0.5} />
        </mesh>
      </group>
      <group position={[0.2, 0.6, 0]}>
        <mesh ref={rightLeg} castShadow position={[0, -0.3, 0]}>
            <boxGeometry args={[0.25, 0.6, 0.25]} />
            <meshStandardMaterial color={darkColor} roughness={0.5} metalness={0.5} />
        </mesh>
      </group>
      
      {/* Backpack / Jetpack */}
      <mesh castShadow position={[0, 1.0, -0.2]}>
         <boxGeometry args={[0.4, 0.5, 0.15]} />
         <meshStandardMaterial color="#374151" roughness={0.7} />
      </mesh>
    </group>
  );
}

const OBSTACLES = [
    // --- Outer Walls ---
    { position: [0, 2, -40], size: [80, 4, 2], type: 'WALL' }, // North Wall
    { position: [0, 2, 40], size: [80, 4, 2], type: 'WALL' },  // South Wall
    { position: [-40, 2, 0], size: [2, 4, 80], type: 'WALL' }, // West Wall
    { position: [40, 2, 0], size: [2, 4, 80], type: 'WALL' },  // East Wall

    // --- Mid Lane ---
    { position: [0, 1.5, 0], size: [6, 3, 6], type: 'WALL' }, // Mid Center Block
    { position: [-12, 1, 0], size: [2, 2, 10], type: 'WALL' }, // Mid Left Cover
    { position: [12, 1, 0], size: [2, 2, 10], type: 'WALL' }, // Mid Right Cover

    // --- A Site (Left/West) ---
    { position: [-30, 1, -20], size: [4, 2, 4], type: 'CRATE' }, // A Site Box
    { position: [-25, 1.5, -25], size: [8, 3, 2], type: 'WALL' }, // A Site Wall
    { position: [-35, 0.5, -15], size: [2, 1, 2], type: 'CRATE' }, // A Short Cover

    // --- B Site (Right/East) ---
    { position: [30, 1, 20], size: [4, 2, 4], type: 'CRATE' }, // B Site Box
    { position: [25, 1.5, 25], size: [8, 3, 2], type: 'WALL' }, // B Site Wall
    { position: [35, 0.5, 15], size: [2, 1, 2], type: 'CRATE' }, // B Short Cover

    // --- Spawn Protection / Bases ---
    { position: [0, 1, -32], size: [10, 2, 2], type: 'WALL' }, // Blue Spawn Shield
    { position: [0, 1, 32], size: [10, 2, 2], type: 'WALL' }, // Red Spawn Shield
    
    // --- Connectors ---
    { position: [-20, 1, 10], size: [2, 2, 8], type: 'WALL' },
    { position: [20, 1, -10], size: [2, 2, 8], type: 'WALL' },
];

function Map() {
  return (
    <group>
      {/* Floor with Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[100, 100]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} metalness={0.2} />
      </mesh>
      <gridHelper args={[100, 100, 0x444444, 0x222222]} position={[0, 0.01, 0]} />
      
      {/* Obstacles */}
      {OBSTACLES.map((obs, i) => (
          <mesh key={i} position={obs.position as [number, number, number]} castShadow receiveShadow>
            <boxGeometry args={obs.size as [number, number, number]} />
            <meshStandardMaterial 
                color={obs.type === 'CRATE' ? '#d97706' : '#6b7280'} 
                roughness={obs.type === 'CRATE' ? 0.8 : 0.5}
                metalness={obs.type === 'CRATE' ? 0.1 : 0.4}
            />
          </mesh>
      ))}
    </group>
  );
}

import PauseMenu from './PauseMenu';

function PlayerControls({ isThirdPerson, toggleView }: { isThirdPerson: boolean, toggleView: () => void }) {
  const { player, stompClient, room, settings } = useGameStore();
  const { camera, gl } = useThree();
  const keys = useRef<{ [key: string]: boolean }>({});
  const lastUpdate = useRef(0);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const euler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  
  // Physics State
  const velocity = useRef(new THREE.Vector3(0, 0, 0));
  const isGrounded = useRef(false);
  const PLAYER_HEIGHT = 1.6;
  const PLAYER_RADIUS = 0.3;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
            e.preventDefault();
        }
        if (e.code === 'F5') {
            e.preventDefault();
            toggleView();
        }
        keys.current[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => keys.current[e.code] = false;
    
    const handleMouseMove = (e: MouseEvent) => {
        if (!isLocked) return;
        
        const scale = 0.002;
        euler.current.setFromQuaternion(camera.quaternion);
        
        euler.current.y -= e.movementX * scale * settings.sensitivityX;
        euler.current.x -= e.movementY * scale * settings.sensitivityY;
        
        euler.current.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, euler.current.x));
        
        camera.quaternion.setFromEuler(euler.current);
    };

    const onLockChange = () => {
        setIsLocked(!!document.pointerLockElement);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('pointerlockchange', onLockChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
    };
  }, [isLocked, settings, camera, toggleView]);

  useFrame((state, delta) => {
    if (!player || !room || !isLocked) return;

    // --- Physics Constants ---
    const GRAVITY = 20;
    const JUMP_FORCE = 8;
    
    const isCrouching = keys.current['ControlLeft'];
    const isSprinting = keys.current['ShiftLeft'] && !isCrouching;
    
    const MOVE_SPEED = isCrouching ? 4 : (isSprinting ? 18 : 10);
    const CAMERA_HEIGHT = isCrouching ? 1.0 : 1.6;

    // --- Movement Input ---
    const direction = new THREE.Vector3();
    const frontVector = new THREE.Vector3(
      0,
      0,
      Number(keys.current[settings.keybinds.backward] || 0) - Number(keys.current[settings.keybinds.forward] || 0)
    );
    const sideVector = new THREE.Vector3(
      Number(keys.current[settings.keybinds.left] || 0) - Number(keys.current[settings.keybinds.right] || 0),
      0,
      0
    );

    direction
      .subVectors(frontVector, sideVector)
      .normalize()
      .multiplyScalar(MOVE_SPEED * delta)
      .applyEuler(new THREE.Euler(0, euler.current.y, 0)); // Move relative to raw Yaw input

    // --- Apply Gravity ---
    if (isGrounded.current) {
        if (keys.current['Space']) {
            velocity.current.y = JUMP_FORCE;
            isGrounded.current = false;
        } else {
            velocity.current.y = 0;
        }
    } else {
        velocity.current.y -= GRAVITY * delta;
    }

    // --- Collision Detection (AABB) ---
    const oldPos = new THREE.Vector3(player.x, player.y, player.z);
    const newPos = oldPos.clone();
    
    // X Movement
    newPos.x += direction.x;
    if (checkCollision(newPos)) {
        newPos.x = oldPos.x; // Revert X if collision
    }
    
    // Z Movement
    newPos.z += direction.z;
    if (checkCollision(newPos)) {
        newPos.z = oldPos.z; // Revert Z if collision
    }

    // Y Movement (Gravity/Jump)
    newPos.y += velocity.current.y * delta;
    
    // Ground Check (Simple floor at y=0)
    if (newPos.y <= 0) {
        newPos.y = 0;
        isGrounded.current = true;
        velocity.current.y = 0;
    } else {
        isGrounded.current = false;
        // Check ceiling/obstacle top collisions if needed, but for now just floor
        // Actually we should check vertical collision with obstacles too (standing on top)
        if (checkCollision(newPos)) {
             // If falling and hit something, land on it
             if (velocity.current.y < 0) {
                 // Smart check: if we were above the obstacle before, we land on it.
                 // Find the obstacle we hit
                 const hitObs = getCollidingObstacle(newPos);
                 if (hitObs) {
                     const obsTop = hitObs.position[1] + hitObs.size[1]/2;
                     if (oldPos.y >= obsTop) {
                         newPos.y = obsTop;
                         isGrounded.current = true;
                         velocity.current.y = 0;
                     } else {
                         // Hit side or bottom
                         newPos.y = oldPos.y;
                         velocity.current.y = 0; // Bonk head
                     }
                 }
            }
        }
    }

    // --- Animation State ---
    let animState: 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'CROUCH' = 'IDLE';
    
    if (isGrounded.current) {
        if (direction.lengthSq() > 0) {
            animState = isSprinting ? 'RUN' : 'WALK';
        } else {
            animState = 'IDLE';
        }
        if (isCrouching) animState = 'CROUCH';
    } else {
        animState = 'JUMP';
    }
    
    player.animationState = animState;

    // --- Update Player State ---
    player.x = newPos.x;
    player.y = newPos.y;
    player.z = newPos.z;
    
    // --- Camera Update ---
    if (isThirdPerson) {
        // Third Person Camera (Fortnite Style)
        // Offset: Right, Up, Back
        const offset = new THREE.Vector3(1.0, 0.5, 3.5); 
        offset.applyEuler(new THREE.Euler(0, euler.current.y, 0)); // Rotate offset by Yaw only
        
        // Apply Pitch to the camera position relative to the pivot (optional, but standard 3rd person usually orbits)
        // Actually, for a shooter, we usually want the camera to rotate around the player's head/pivot.
        // Let's calculate position based on rotation.
        
        const pivot = new THREE.Vector3(player.x, player.y + 1.5, player.z);
        const relativePos = new THREE.Vector3(1.0, 0, 3.5); // Right, Back (local space)
        
        // Apply full rotation (Yaw + Pitch) to the relative vector? 
        // No, usually we just rotate around Y for the body, but camera pitch rotates around the pivot.
        
        // Let's stick to a simpler orbit:
        // 1. Start at pivot
        // 2. Rotate vector (0, 0, dist) by Euler (Yaw + Pitch)
        // 3. Add 'Right' offset in camera space
        
        const cameraRotation = new THREE.Euler(euler.current.x, euler.current.y, 0, 'YXZ');
        camera.quaternion.setFromEuler(cameraRotation);
        
        const dist = 3.5;
        const rightOffset = 1.0;
        
        // Calculate position: Pivot + Back(rotated) + Right(rotated)
        const back = new THREE.Vector3(0, 0, dist).applyEuler(cameraRotation);
        const right = new THREE.Vector3(rightOffset, 0, 0).applyEuler(cameraRotation);
        
        camera.position.copy(pivot).add(back).add(right);
        
    } else {
        // First Person Camera
        camera.quaternion.setFromEuler(euler.current);
        camera.position.x = player.x;
        camera.position.z = player.z;
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, player.y + CAMERA_HEIGHT, 0.2);
    }

    // --- Game Logic (CTF & Sync) ---
    if (room.gameMode === 'CTF') {
        // Pickup Flag (Center)
        if (!room.flagCarrierId && player.x > -1 && player.x < 1 && player.z > -1 && player.z < 1) {
            stompClient.publish({ 
                destination: `/app/flag/${room.code}`, 
                body: JSON.stringify({ action: 'PICKUP', playerId: player.id }),
                headers: { 'content-type': 'application/json' }
            });
        }
        
        // Capture Flag (Base)
        if (player.hasFlag) {
            // Red Base (10, 10)
            if (player.team === 'RED' && player.x > 8 && player.x < 12 && player.z > 8 && player.z < 12) {
                 stompClient.publish({ 
                     destination: `/app/flag/${room.code}`, 
                     body: JSON.stringify({ action: 'CAPTURE', playerId: player.id }),
                     headers: { 'content-type': 'application/json' }
                 });
            }
            // Blue Base (-10, -10)
            if (player.team === 'BLUE' && player.x > -12 && player.x < -8 && player.z > -12 && player.z < -8) {
                 stompClient.publish({ 
                     destination: `/app/flag/${room.code}`, 
                     body: JSON.stringify({ action: 'CAPTURE', playerId: player.id }),
                     headers: { 'content-type': 'application/json' }
                 });
            }
        }
    }
    
    // Send update to server (throttled)
    const now = Date.now();
    if (now - lastUpdate.current > 50) { // 20 updates per second
        player.rotationY = euler.current.y; // Sync rotation
        stompClient.publish({ 
            destination: `/app/move/${room.code}`, 
            body: JSON.stringify(player),
            headers: { 'content-type': 'application/json' }
        });
        lastUpdate.current = now;
    }
  });

  function checkCollision(pos: THREE.Vector3) {
      return getCollidingObstacle(pos) !== null;
  }

  function getCollidingObstacle(pos: THREE.Vector3) {
      const PLAYER_RADIUS = 0.3; // Approximate radius
      for (const obs of OBSTACLES) {
          const halfSize = [obs.size[0]/2, obs.size[1]/2, obs.size[2]/2];
          const min = [obs.position[0] - halfSize[0], obs.position[1] - halfSize[1], obs.position[2] - halfSize[2]];
          const max = [obs.position[0] + halfSize[0], obs.position[1] + halfSize[1], obs.position[2] + halfSize[2]];

          // Simple AABB vs Point (with radius padding)
          if (pos.x + PLAYER_RADIUS > min[0] && pos.x - PLAYER_RADIUS < max[0] &&
              pos.y >= min[1] && pos.y < max[1] && // Removed +0.1 to allow walking on top
              pos.z + PLAYER_RADIUS > min[2] && pos.z - PLAYER_RADIUS < max[2]) {
              return obs;
          }
      }
      return null;
  }
  
  // Shooting Logic
  useEffect(() => {
      const handleMouseDown = (e: MouseEvent) => {
          if (!isLocked || !player || !room) return;
          if (e.button === 0) { // Left Click
              // Raycast
              const raycaster = new THREE.Raycaster();
              // In Third Person, we still want to shoot from center of screen (camera)
              raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
              
              const intersects = raycaster.intersectObjects(camera.parent?.parent?.children || [], true);
              
              let hitPoint = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(100)); // Default far point
              let hitPlayerId = null;

              for (const intersect of intersects) {
                  if (intersect.object.userData.playerId && intersect.object.userData.playerId !== player.id) {
                      hitPoint = intersect.point;
                      hitPlayerId = intersect.object.userData.playerId;
                      break; // Hit first player
                  }
              }

              // Send Shoot Event (Visuals)
              stompClient.publish({
                  destination: `/app/shoot/${room.code}`,
                  body: JSON.stringify({
                      shooterId: player.id,
                      origin: { x: player.x, y: player.y + 1.3, z: player.z }, // Gun pos
                      target: { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z }
                  }),
                  headers: { 'content-type': 'application/json' }
              });

              // Send Hit Event (Damage)
              if (hitPlayerId) {
                  stompClient.publish({
                      destination: `/app/hit/${room.code}`,
                      body: JSON.stringify({
                          shooterId: player.id,
                          targetId: hitPlayerId,
                          damage: 25 // Fixed damage for now
                      }),
                      headers: { 'content-type': 'application/json' }
                  });
              }
          }
      };
      
      window.addEventListener('mousedown', handleMouseDown);
      return () => window.removeEventListener('mousedown', handleMouseDown);
  }, [isLocked, player, room, stompClient, camera]);

  return null; // No visual component
}

function Flag() {
    const ref = useRef<THREE.Group>(null);
    useFrame((state) => {
        if (ref.current) {
            ref.current.rotation.y += 0.02;
            ref.current.position.y = 1 + Math.sin(state.clock.elapsedTime * 2) * 0.2;
        }
    });

    return (
        <group ref={ref} position={[0, 1, 0]}>
            <mesh>
                <cylinderGeometry args={[0.05, 0.05, 2]} />
                <meshStandardMaterial color="gold" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.5, 0.4]}>
                <boxGeometry args={[0.1, 0.6, 0.8]} />
                <meshStandardMaterial color="yellow" emissive="orange" emissiveIntensity={0.5} />
            </mesh>
            <pointLight distance={3} intensity={2} color="gold" />
        </group>
    );
}

function Base({ team, position }: { team: string, position: [number, number, number] }) {
    return (
        <group position={position}>
            <mesh receiveShadow>
                <cylinderGeometry args={[2, 2, 0.1]} />
                <meshStandardMaterial color={team === 'RED' ? '#ef4444' : '#3b82f6'} opacity={0.3} transparent />
            </mesh>
            <pointLight color={team === 'RED' ? 'red' : 'blue'} distance={5} intensity={2} position={[0, 1, 0]} />
            <mesh position={[0, 0.1, 0]} rotation={[-Math.PI/2, 0, 0]}>
                 <ringGeometry args={[1.8, 2, 32]} />
                 <meshBasicMaterial color={team === 'RED' ? 'red' : 'blue'} />
            </mesh>
        </group>
    );
}

export default function GameCanvas() {
  const { room, player } = useGameStore();
  const [paused, setPaused] = useState(false);
  const [isThirdPerson, setIsThirdPerson] = useState(false);

  const handleResume = () => {
      setPaused(false);
      // Re-lock pointer and enter full screen
      const canvas = document.querySelector('canvas');
      canvas?.requestPointerLock();
      document.documentElement.requestFullscreen().catch((err) => {
          console.log("Full screen denied:", err);
      });
  };

  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
          if (e.code === 'Escape') {
              e.preventDefault();
              setPaused(prev => {
                  const newPaused = !prev;
                  if (newPaused) {
                      document.exitPointerLock();
                      // document.exitFullscreen().catch(() => {}); // User requested to NOT force exit full screen
                  } else {
                      // Resuming via Esc is tricky because we need user interaction for full screen
                      // But since we are in a keydown event, it might work
                      document.documentElement.requestFullscreen().catch(() => {});
                  }
                  return newPaused;
              });
          }
          // Try to prevent Ctrl+W
          if (e.ctrlKey && (e.code === 'KeyW' || e.key === 'w')) {
              e.preventDefault();
          }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div id="game-canvas" className="w-full h-full">
        {paused && <PauseMenu onResume={handleResume} />}
        
        <div className="absolute top-0 left-0 w-full p-4 z-10 select-none pointer-events-none flex justify-between items-start">
            <div className="bg-black/50 backdrop-blur-md p-4 rounded-xl border border-white/10">
                <h1 className="text-2xl font-bold text-white mb-2">Mode: <span className="text-yellow-400">{room?.gameMode}</span></h1>
                {room?.gameMode !== 'FFA' && (
                    <div className="flex gap-6 text-xl font-mono">
                        <div className="text-red-500 font-bold drop-shadow-md">RED: {room?.teamScores['RED']}</div>
                        <div className="text-blue-500 font-bold drop-shadow-md">BLUE: {room?.teamScores['BLUE']}</div>
                    </div>
                )}
            </div>
            
            <div className="bg-black/50 backdrop-blur-md p-4 rounded-xl border border-white/10 text-right">
                <div className="text-white text-lg">Health</div>
                <div className="w-48 h-4 bg-gray-700 rounded-full overflow-hidden">
                    <div 
                        className="h-full bg-green-500 transition-all duration-300" 
                        style={{ width: `${player?.health}%` }}
                    />
                </div>
            </div>
        </div>
        
        {player?.hasFlag && (
            <div className="absolute top-20 left-1/2 transform -translate-x-1/2 bg-yellow-500/80 text-black px-6 py-2 rounded-full font-bold animate-pulse z-20 shadow-lg border-2 border-yellow-300">
                🚩 YOU HAVE THE FLAG! RETURN TO BASE!
            </div>
        )}
        
        <div className="absolute bottom-4 left-4 text-white/50 text-sm z-10">
            WASD to Move • Mouse to Look • F5 View • ESC to Pause
        </div>
        
        <Canvas shadows camera={{ position: [0, 2, 5], fov: 75 }} onPointerDown={(e) => {
            if (!paused) {
                (e.target as HTMLElement).requestPointerLock();
                document.documentElement.requestFullscreen().catch((err) => console.log(err));
            }
        }}>
          <Sky sunPosition={[100, 20, 100]} />
          <ambientLight intensity={0.3} />
          <pointLight position={[10, 10, 10]} castShadow intensity={1.5} shadow-mapSize={[2048, 2048]} />
          <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
          <Map />
          
          {room?.gameMode === 'CTF' && (
              <>
                  {!room.flagCarrierId && <Flag />}
                  <Base team="RED" position={[10, 0.1, 10]} />
                  <Base team="BLUE" position={[-10, 0.1, -10]} />
              </>
          )}
          
          {room && Object.values(room.players).map((p: any) => (
            (p.id !== player?.id || isThirdPerson) && <PlayerModel key={p.id} player={p.id === player?.id ? player : p} isLocal={p.id === player?.id} />
          ))}
          
          {!paused && <PlayerControls isThirdPerson={isThirdPerson} toggleView={() => setIsThirdPerson(prev => !prev)} />}
          <SoftShadows />
          <Tracers />
        </Canvas>
        
        {/* Crosshair */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="9" y="0" width="2" height="20" fill="white" fillOpacity="0.8" style={{filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / 0.3))'}}/>
                <rect x="0" y="9" width="20" height="2" fill="white" fillOpacity="0.8" style={{filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / 0.3))'}}/>
            </svg>
        </div>
        
        <Scoreboard />
    </div>
  );
}

function Tracers() {
    const { stompClient, room } = useGameStore();
    const [tracers, setTracers] = useState<{id: string, start: THREE.Vector3, end: THREE.Vector3, timestamp: number}[]>([]);

    useEffect(() => {
        if (!stompClient || !room) return;
        
        const sub = stompClient.subscribe(`/topic/shoot/${room.code}`, (msg: any) => {
            const data = JSON.parse(msg.body);
            // Don't render own tracers here if we want instant feedback, but for simplicity render all
            const start = new THREE.Vector3(data.origin.x, data.origin.y, data.origin.z);
            const end = new THREE.Vector3(data.target.x, data.target.y, data.target.z);
            
            setTracers(prev => [...prev, { id: Math.random().toString(), start, end, timestamp: Date.now() }]);
        });
        
        return () => sub.unsubscribe();
    }, [stompClient, room]);

    useFrame(() => {
        const now = Date.now();
        setTracers(prev => prev.filter(t => now - t.timestamp < 100)); // Remove after 100ms
    });

    return (
        <group>
            {tracers.map(t => (
                <mesh key={t.id}>
                    <bufferGeometry>
                        <bufferAttribute 
                            attach="attributes-position" 
                            count={2} 
                            array={new Float32Array([t.start.x, t.start.y, t.start.z, t.end.x, t.end.y, t.end.z])} 
                            itemSize={3} 
                        />
                    </bufferGeometry>
                    <lineBasicMaterial color="yellow" linewidth={2} opacity={0.8} transparent />
                </mesh>
            ))}
        </group>
    );
}
