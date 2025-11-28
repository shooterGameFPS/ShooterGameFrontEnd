'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls, Stars, Sky, SoftShadows } from '@react-three/drei';
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store';
import Scoreboard from './Scoreboard';
import * as THREE from 'three';

function PlayerModel({ player, isLocal }: { player: any, isLocal: boolean }) {
  const color = player.team === 'RED' ? '#ef4444' : player.team === 'BLUE' ? '#3b82f6' : '#ff00ff';
  const darkColor = '#1f2937';
  
  const group = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Mesh>(null);
  const leftLeg = useRef<THREE.Mesh>(null);
  const rightLeg = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const leftArmGroup = useRef<THREE.Group>(null);
  const rightArmGroup = useRef<THREE.Group>(null);
  const backpack = useRef<THREE.Mesh>(null);
  const chestArmor = useRef<THREE.Mesh>(null);
  
  useFrame((state) => {
      if (!group.current) return;

      const time = state.clock.getElapsedTime();
      const animState = player.animationState || 'IDLE';
      const delta = state.clock.getDelta(); 
      const lerpFactor = 0.2;

      // Default Targets (Idle)
      let tBodyY = 0.9;
      let tBodyRotX = 0;
      let tHeadY = 1.45;
      let tHeadRotX = 0;
      let tLeftArmRotX = 0;
      let tRightArmRotX = 0;
      let tLeftLegRotX = 0;
      let tRightLegRotX = 0;
      let tLeftLegPosZ = 0;
      let tRightLegPosZ = 0;
      
      // New Targets for Arms/Backpack/Armor
      let tArmGroupY = 1.25; // Raised to align with top of torso (0.9 + 0.35)
      let tArmGroupZ = 0;
      let tBackpackY = 1.0;
      let tChestArmorY = 1.0;

      // Calculate Targets based on State
      if (animState === 'IDLE') {
          // Idle Animation (Breathing / Swaying)
          const breathSpeed = 2;
          tBodyY = 0.9 + Math.sin(time * breathSpeed) * 0.02;
          tArmGroupY = 1.25 + Math.sin(time * breathSpeed) * 0.02;
          tBackpackY = 1.0 + Math.sin(time * breathSpeed) * 0.02;
          tChestArmorY = 1.0 + Math.sin(time * breathSpeed) * 0.02;
          tBodyRotX = Math.sin(time * breathSpeed * 0.5) * 0.02;
          
          if (leftArm.current) tLeftArmRotX = Math.sin(time * breathSpeed) * 0.05;
          if (rightArm.current) tRightArmRotX = Math.sin(time * breathSpeed) * 0.05;

      } else if (animState === 'WALK') {
          const speed = 10;
          tLeftArmRotX = Math.sin(time * speed) * 0.5;
          tRightArmRotX = -Math.sin(time * speed) * 0.5;
          
          tLeftLegRotX = -Math.sin(time * speed) * 0.5;
          tRightLegRotX = Math.sin(time * speed) * 0.5;
          
          // Leg Z Movement (Stepping)
          tLeftLegPosZ = Math.sin(time * speed) * 0.2;
          tRightLegPosZ = -Math.sin(time * speed) * 0.2;

      } else if (animState === 'RUN') {
          const speed = 15;
          tLeftArmRotX = Math.sin(time * speed) * 0.8;
          tRightArmRotX = -Math.sin(time * speed) * 0.8;
          
          tLeftLegRotX = -Math.sin(time * speed) * 0.8;
          tRightLegRotX = Math.sin(time * speed) * 0.8;
          
          tLeftLegPosZ = Math.sin(time * speed) * 0.3;
          tRightLegPosZ = -Math.sin(time * speed) * 0.3;
          
          tBodyRotX = 0.1; // Lean forward slightly
          tArmGroupZ = 0.05; // Arms move slightly forward with lean

      } else if (animState === 'JUMP') {
          tLeftArmRotX = -2.5;
          tRightArmRotX = -2.5;
          tLeftLegRotX = 0.5;
          tRightLegRotX = 0.5;
          tBodyY = 1.0; // Jump up visual
          tHeadY = 1.55;
          tArmGroupY = 1.15; // Raised
          tBackpackY = 1.1;
          tChestArmorY = 1.1;

      } else if (animState === 'CROUCH') {
          tBodyY = 0.6;
          tBodyRotX = 0.2;
          tHeadY = 1.15;
          tHeadRotX = -0.2;
          
          tArmGroupY = 0.95; // Lower arms but aligned with crouched torso top (0.6 + 0.35)
          tArmGroupZ = 0.1; // Move arms forward to match body lean
          tBackpackY = 0.7; // Lower backpack
          tChestArmorY = 0.7; // Lower chest armor

          // Tactical Crouch Pose
          tLeftLegRotX = -1.0; // Deep bend
          tRightLegRotX = 1.0; // Knee on ground style
          tLeftLegPosZ = 0.2;
          tRightLegPosZ = -0.2;

          tLeftArmRotX = -0.5;
          tRightArmRotX = -0.5;

      } else if (animState === 'CROUCH_WALK') {
          tBodyY = 0.6;
          tBodyRotX = 0.2;
          tHeadY = 1.15;
          tHeadRotX = -0.2;
          
          tArmGroupY = 0.95;
          tArmGroupZ = 0.1;
          tBackpackY = 0.7;
          tChestArmorY = 0.7;

          const speed = 8; // Slower than walk
          // Crouch Walk Animation (smaller steps, kept low)
          // Arms swing
          tLeftArmRotX = Math.sin(time * speed) * 0.5 - 0.5; 
          tRightArmRotX = -Math.sin(time * speed) * 0.5 - 0.5;
          
          // Legs swing and step (Duck Walk / Tactical Walk)
          // Alternate between -1.0 (Forward) and 1.0 (Back/Knee Down)
          tLeftLegRotX = -Math.sin(time * speed) * 1.0; 
          tRightLegRotX = Math.sin(time * speed) * 1.0;
          
          tLeftLegPosZ = Math.sin(time * speed) * 0.3;
          tRightLegPosZ = -Math.sin(time * speed) * 0.3;
      }

      // Apply Lerp
      if (body.current) {
          body.current.position.y = THREE.MathUtils.lerp(body.current.position.y, tBodyY, lerpFactor);
          body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, tBodyRotX, lerpFactor);
      }
      if (head.current) {
          head.current.position.y = THREE.MathUtils.lerp(head.current.position.y, tHeadY, lerpFactor);
          head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, tHeadRotX, lerpFactor);
      }
      
      // Animate Arm Groups Y and Z
      if (leftArmGroup.current) {
          leftArmGroup.current.position.y = THREE.MathUtils.lerp(leftArmGroup.current.position.y, tArmGroupY, lerpFactor);
          leftArmGroup.current.position.z = THREE.MathUtils.lerp(leftArmGroup.current.position.z, tArmGroupZ, lerpFactor);
      }
      if (rightArmGroup.current) {
          rightArmGroup.current.position.y = THREE.MathUtils.lerp(rightArmGroup.current.position.y, tArmGroupY, lerpFactor);
          rightArmGroup.current.position.z = THREE.MathUtils.lerp(rightArmGroup.current.position.z, tArmGroupZ, lerpFactor);
      }
      
      // Animate Backpack Y
      if (backpack.current) backpack.current.position.y = THREE.MathUtils.lerp(backpack.current.position.y, tBackpackY, lerpFactor);
      
      // Animate Chest Armor Y
      if (chestArmor.current) chestArmor.current.position.y = THREE.MathUtils.lerp(chestArmor.current.position.y, tChestArmorY, lerpFactor);

      // Animate Chest Armor Y
      if (chestArmor.current) chestArmor.current.position.y = THREE.MathUtils.lerp(chestArmor.current.position.y, tChestArmorY, lerpFactor);

      // Rotate Arm Groups (Pivot at Shoulder)
      if (leftArmGroup.current) {
          leftArmGroup.current.rotation.x = THREE.MathUtils.lerp(leftArmGroup.current.rotation.x, tLeftArmRotX, lerpFactor);
      }
      if (rightArmGroup.current) {
          rightArmGroup.current.rotation.x = THREE.MathUtils.lerp(rightArmGroup.current.rotation.x, tRightArmRotX, lerpFactor);
      }
      
      // Reset mesh rotation (optional, but good for safety if we switched logic)
      if (leftArm.current) leftArm.current.rotation.x = 0;
      if (rightArm.current) rightArm.current.rotation.x = 0;
      
      if (leftLeg.current) {
          leftLeg.current.rotation.x = THREE.MathUtils.lerp(leftLeg.current.rotation.x, tLeftLegRotX, lerpFactor);
          leftLeg.current.position.z = THREE.MathUtils.lerp(leftLeg.current.position.z, tLeftLegPosZ, lerpFactor);
      }
      if (rightLeg.current) {
          rightLeg.current.rotation.x = THREE.MathUtils.lerp(rightLeg.current.rotation.x, tRightLegRotX, lerpFactor);
          rightLeg.current.position.z = THREE.MathUtils.lerp(rightLeg.current.position.z, tRightLegPosZ, lerpFactor);
      }

      // Sync Model Position & Rotation (No lerp for position sync to avoid lag)
      group.current.position.set(player.x, player.y, player.z);
      group.current.rotation.set(0, player.rotationY + Math.PI, 0);
  });
  
  return (
    <group ref={group}>
      {/* Torso */}
      <mesh ref={body} castShadow receiveShadow position={[0, 0.9, 0]} userData={{ playerId: player.id }}>
        <boxGeometry args={[0.6, 0.7, 0.3]} />
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.6} />
      </mesh>
      
      {/* Chest Armor */}
      <mesh ref={chestArmor} castShadow receiveShadow position={[0, 1.0, 0.16]}>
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
      <group ref={leftArmGroup} position={[-0.45, 1.1, 0]}>
        <mesh ref={leftArm} castShadow position={[0, -0.3, 0]}>
            <boxGeometry args={[0.2, 0.6, 0.2]} />
            <meshStandardMaterial color={darkColor} roughness={0.5} metalness={0.5} />
        </mesh>
      </group>
      <group ref={rightArmGroup} position={[0.45, 1.1, 0]}>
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
      <mesh ref={backpack} castShadow position={[0, 1.0, -0.2]}>
         <boxGeometry args={[0.4, 0.5, 0.15]} />
         <meshStandardMaterial color="#374151" roughness={0.7} />
      </mesh>
    </group>
  );
}



const OBSTACLES = [
    // --- Outer Boundaries (120x120) ---
    { position: [0, 5, 60], size: [120, 10, 2], type: 'WALL' }, // South (T Spawn Back)
    { position: [0, 5, -60], size: [120, 10, 2], type: 'WALL' },  // North (CT Spawn Back)
    { position: [-60, 5, 0], size: [2, 10, 120], type: 'WALL' }, // West (B/Tunnels Back)
    { position: [60, 5, 0], size: [2, 10, 120], type: 'WALL' },  // East (Long A Back)

    // --- T Spawn Area (South) ---
    { position: [0, 1, 50], size: [40, 2, 10], type: 'PLATFORM' }, // T Spawn Platform
    // T Ramp (Rotated)
    { position: [0, 1.5, 42], size: [20, 0.5, 8], type: 'PLATFORM', rotation: [0.2, 0, 0] }, // T Ramp Slope
    { position: [15, 1, 50], size: [2, 2, 2], type: 'PLANT' }, // T Spawn Bush
    { position: [-15, 1, 50], size: [2, 2, 2], type: 'PLANT' }, // T Spawn Bush

    // --- Long A (East) ---
    { position: [40, 3, 20], size: [2, 6, 40], type: 'WALL' }, // Long A Left Wall
    { position: [55, 3, 20], size: [2, 6, 40], type: 'WALL' }, // Long A Right Wall
    { position: [47.5, 0.5, -20], size: [15, 1, 15], type: 'PLATFORM' }, // Pit
    { position: [45, 1.5, -35], size: [3, 3, 3], type: 'CRATE' }, // Pit Crate
    { position: [40, 3, -40], size: [2, 6, 20], type: 'WALL' }, // Long Doors Wall
    // Long A Ramp out of Pit
    { position: [47.5, 1, -10], size: [10, 0.5, 8], type: 'PLATFORM', rotation: [-0.2, 0, 0] }, // Pit Ramp

    // --- A Site (North East) ---
    { position: [30, 1, -30], size: [20, 2, 20], type: 'PLATFORM' }, // A Site Plat
    { position: [30, 3, -30], size: [3, 2, 3], type: 'CRATE' }, // A Site Crate 1
    { position: [35, 3, -25], size: [3, 2, 3], type: 'CRATE' }, // A Site Crate 2
    { position: [25, 3, -10], size: [2, 6, 20], type: 'WALL' }, // Short A Wall (Catwalk)

    // --- Short A / Catwalk ---
    { position: [15, 2, -10], size: [10, 1, 30], type: 'PLATFORM' }, // Catwalk Floor
    // Catwalk Stairs (Simplified as small platforms)
    { position: [15, 0.5, 6], size: [10, 0.5, 2], type: 'PLATFORM' }, // Step 1
    { position: [15, 1.0, 8], size: [10, 0.5, 2], type: 'PLATFORM' }, // Step 2
    { position: [15, 1.5, 10], size: [10, 0.5, 2], type: 'PLATFORM' }, // Step 3
    
    // --- Mid (Center) ---
    { position: [-5, 3, 0], size: [2, 6, 40], type: 'WALL' }, // Mid Left Wall
    { position: [5, 3, 0], size: [2, 6, 40], type: 'WALL' },  // Mid Right Wall
    // Mid Doors Frame
    { position: [0, 4, 10], size: [10, 2, 2], type: 'WALL' }, // Top
    { position: [-4, 2, 10], size: [2, 4, 2], type: 'WALL' }, // Left Frame
    { position: [4, 2, 10], size: [2, 4, 2], type: 'WALL' }, // Right Frame
    
    { position: [0, 1.5, -5], size: [3, 3, 3], type: 'CRATE' }, // Xbox (Mid Box)

    // --- B Site (North West) ---
    { position: [-35, 1, -30], size: [25, 2, 25], type: 'PLATFORM' }, // B Site Plat
    { position: [-35, 3, -30], size: [3, 2, 3], type: 'CRATE' }, // B Site Crate 1
    { position: [-30, 3, -35], size: [3, 2, 3], type: 'CRATE' }, // B Site Crate 2
    // B Doors Frame
    { position: [-20, 4, -20], size: [2, 2, 10], type: 'WALL' }, // Top
    { position: [-20, 2, -16], size: [2, 4, 2], type: 'WALL' }, // Side 1
    { position: [-20, 2, -24], size: [2, 4, 2], type: 'WALL' }, // Side 2

    { position: [-30, 3, -15], size: [10, 6, 2], type: 'WALL' }, // B Window Wall
    { position: [-30, 1.5, -15], size: [4, 1, 2], type: 'PLATFORM' }, // B Window Ledge

    // --- Tunnels (West) ---
    { position: [-30, 3, 10], size: [20, 6, 2], type: 'WALL' }, // Upper Tunnel Wall South
    { position: [-30, 3, 30], size: [20, 6, 2], type: 'WALL' }, // Upper Tunnel Wall North
    { position: [-40, 6, 20], size: [20, 1, 40], type: 'PLATFORM' }, // Tunnel Roof (Visual)
    { position: [-25, 1.5, 20], size: [3, 3, 3], type: 'CRATE' }, // Tunnel Crate
    // Tunnel Stairs
    { position: [-25, 0.5, 10], size: [8, 0.5, 2], type: 'PLATFORM' }, // Step 1
    { position: [-25, 1.0, 8], size: [8, 0.5, 2], type: 'PLATFORM' }, // Step 2

    // --- CT Spawn (North) ---
    { position: [0, 1, -50], size: [20, 2, 10], type: 'PLATFORM' }, // CT Spawn Plat
    { position: [0, 3, -40], size: [20, 6, 2], type: 'WALL' }, // CT Spawn Front Wall
];

function Map() {
  return (
    <group>
      {/* Floor with Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#e6c288" roughness={0.9} metalness={0.1} />
      </mesh>
      <gridHelper args={[120, 120, 0x8b4513, 0xd2b48c]} position={[0, 0.01, 0]} />
      
      {/* Obstacles */}
      {OBSTACLES.map((obs, i) => (
          <mesh 
            key={i} 
            position={obs.position as [number, number, number]} 
            rotation={obs.rotation ? (obs.rotation as [number, number, number]) : [0, 0, 0]}
            castShadow 
            receiveShadow
          >
            <boxGeometry args={obs.size as [number, number, number]} />
            <meshStandardMaterial 
                color={
                    obs.type === 'CRATE' ? '#8b4513' : 
                    (obs.type === 'PLATFORM' ? '#e6c288' : 
                    (obs.type === 'PLANT' ? '#228b22' : '#d2b48c'))
                } 
                roughness={obs.type === 'CRATE' ? 0.9 : 0.8}
                metalness={obs.type === 'CRATE' ? 0.1 : 0.2}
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
    const GRAVITY = 30;
    const JUMP_FORCE = 8;
    
    const isCrouching = keys.current['ControlLeft'];
    const isSprinting = keys.current['ShiftLeft'] && !isCrouching;
    
    const MOVE_SPEED = isCrouching ? 3 : (isSprinting ? 8 : 5);
    const CAMERA_HEIGHT = isCrouching ? 1.0 : 1.45;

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

    // --- Unstuck / Anti-Clip ---
    // If we start the frame inside an obstacle (e.g. spawn glitch), push to top
    const stuckObs = getCollidingObstacle(oldPos);
    if (stuckObs) {
         const obsTop = stuckObs.position[1] + stuckObs.size[1]/2;
         newPos.y = Math.max(newPos.y, obsTop);
         velocity.current.y = 0;
    }
    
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
    
    // Ground Check Logic
    let onGround = false;

    // 1. Check Floor
    if (newPos.y <= 0) {
        newPos.y = 0;
        onGround = true;
        velocity.current.y = 0;
    } else {
        // 2. Check Obstacles (Falling / Landing)
        if (velocity.current.y <= 0) {
             const hitObs = getCollidingObstacle(newPos);
             if (hitObs) {
                 const obsTop = hitObs.position[1] + hitObs.size[1]/2;
                 if (oldPos.y >= obsTop - 0.1) { // Allow slight tolerance
                     newPos.y = obsTop;
                     onGround = true;
                     velocity.current.y = 0;
                 } else {
                     // Hit side/bottom
                     newPos.y = oldPos.y;
                     velocity.current.y = 0;
                 }
             } else {
                 // 3. Check if we are standing on something (Probe down)
                 // This prevents flickering when velocity is 0
                 const probePos = newPos.clone();
                 probePos.y -= 0.1; // Look slightly down
                 const groundObs = getCollidingObstacle(probePos);
                 if (groundObs) {
                     const obsTop = groundObs.position[1] + groundObs.size[1]/2;
                     // If we are just above it
                     if (Math.abs(newPos.y - obsTop) < 0.2) {
                         newPos.y = obsTop;
                         onGround = true;
                         velocity.current.y = 0;
                     }
                 }
             }
        } else {
            // Jumping up - check ceiling?
            if (checkCollision(newPos)) {
                 newPos.y = oldPos.y;
                 velocity.current.y = 0;
            }
        }
    }
    
    isGrounded.current = onGround;

    // --- Animation State ---
    let animState: 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'CROUCH' | 'CROUCH_WALK' = 'IDLE';
    
    if (isGrounded.current) {
        if (direction.lengthSq() > 0) {
            animState = isSprinting ? 'RUN' : 'WALK';
            if (isCrouching) animState = 'CROUCH_WALK';
        } else {
            animState = 'IDLE';
            if (isCrouching) animState = 'CROUCH';
        }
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
        
        const pivot = new THREE.Vector3(player.x, player.y + CAMERA_HEIGHT, player.z);
        const relativePos = new THREE.Vector3(1.0, 0, 3.5); // Right, Back (local space)
        
        // Apply full rotation (Yaw + Pitch) to the relative vector? 
        // No, usually we just rotate around Y for the body, but camera pitch rotates around the pivot.
        
        // Let's stick to a simpler orbit:
        // 1. Start at pivot
        // 2. Rotate vector (0, 0, dist) by Euler (Yaw + Pitch)
        // 3. Add 'Right' offset in camera space
        
        const cameraRotation = new THREE.Euler(euler.current.x, euler.current.y, 0, 'YXZ');
        camera.quaternion.setFromEuler(cameraRotation);
        
        const dist = 2.5; // Closer to character
        const rightOffset = 0.7; // Slightly tighter to the shoulder
        
        // Calculate Target Position: Pivot + Back(rotated) + Right(rotated)
        const back = new THREE.Vector3(0, 0, dist).applyEuler(cameraRotation);
        const right = new THREE.Vector3(rightOffset, 0, 0).applyEuler(cameraRotation);
        
        const targetPos = pivot.clone().add(back).add(right);
        
        // Camera Collision Check (Raycast from Pivot to Target)
        const dir = new THREE.Vector3().subVectors(targetPos, pivot);
        const totalDist = dir.length();
        dir.normalize();
        
        let collisionDist = totalDist;
        
        // Simple Raycast against obstacles
        // We check points along the line from pivot to target
        const steps = 10;
        for (let i = 1; i <= steps; i++) {
            const d = (totalDist / steps) * i;
            const checkPos = pivot.clone().add(dir.clone().multiplyScalar(d));
            
            if (checkCollision(checkPos)) {
                collisionDist = d - 0.2; // Stop slightly before wall
                if (collisionDist < 0.5) collisionDist = 0.5; // Min distance
                break;
            }
        }
        
        // Set final position based on collision
        camera.position.copy(pivot).add(dir.multiplyScalar(collisionDist));
        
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
          // Try to prevent Ctrl+W, Ctrl+A, Ctrl+S, Ctrl+D (Crouch + Move)
          // We use e.code for physical keys and e.key for characters
          if (e.ctrlKey && (
              ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) || 
              ['w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)
          )) {
              e.preventDefault();
              // e.stopPropagation(); // Removed to allow PlayerControls to receive the event
          }
      };
      // Use capture phase to intercept before bubbling
      window.addEventListener('keydown', handleKeyDown, { capture: true });
      return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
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
        
        <Canvas shadows camera={{ position: [0, 2, 5], fov: 50 }} onPointerDown={(e) => {
            if (!paused) {
                (e.target as HTMLElement).requestPointerLock();
                document.documentElement.requestFullscreen().catch((err) => console.log(err));
            }
        }}>
          <Sky sunPosition={[100, 20, 100]} />
          <ambientLight intensity={0.8} />
          <hemisphereLight args={["#ffffff", "#444444", 0.6]} />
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
                            args={[new Float32Array([t.start.x, t.start.y, t.start.z, t.end.x, t.end.y, t.end.z]), 3]} 
                        />
                    </bufferGeometry>
                    <lineBasicMaterial color="yellow" linewidth={2} opacity={0.8} transparent />
                </mesh>
            ))}
        </group>
    );
}
