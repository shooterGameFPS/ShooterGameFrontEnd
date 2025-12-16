'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls, Stars, Sky, SoftShadows } from '@react-three/drei';
import { useEffect, useRef, useState, Suspense, useMemo } from 'react';
import { useGameStore } from '../store';
import Scoreboard from './Scoreboard';
import * as THREE from 'three';
import { TextureLoader } from 'three';
import { useLoader } from '@react-three/fiber';
import { WeaponModel } from './WeaponModel';

// --- Interfaces ---
interface Weapon {
    name: string;
    price: number;
    slot: number; // 1, 2, 3
    team: 'T' | 'CT' | 'BOTH';
}

const WEAPONS: Weapon[] = [
    { name: 'AK47', price: 2700, slot: 1, team: 'T' },
    { name: 'M4A1S', price: 2900, slot: 1, team: 'CT' },
    { name: 'AWP', price: 4750, slot: 1, team: 'BOTH' },
    { name: 'UMP45', price: 1200, slot: 1, team: 'BOTH' },
    { name: 'NOVA', price: 1050, slot: 1, team: 'BOTH' },
    { name: 'GLOCK', price: 200, slot: 2, team: 'T' },
    { name: 'USP', price: 200, slot: 2, team: 'CT' },
];

function getWeaponPath(weaponName: string): string {
    const map: { [key: string]: string } = {
        'AK47': '/models/weapons/ak47.glb',
        'M4A1S': '/models/weapons/m4a1s.glb',
        'AWP': '/models/weapons/awp.glb',
        'UMP45': '/models/weapons/ump45.glb',
        'NOVA': '/models/weapons/nova.glb',
        'GLOCK': '/models/weapons/glock.glb',
        'USP': '/models/weapons/glock.glb', // Fallback or separate
        'KNIFE': '/models/weapons/knife.glb'
    };
    return map[weaponName] || '';
}

function ViewModel({ player }: { player: any }) {
    const { camera } = useThree();
    const group = useRef<THREE.Group>(null);
    const { room } = useGameStore();

    useFrame((state) => {
        if (group.current) {
            // Attach to camera
            group.current.position.copy(camera.position);
            group.current.quaternion.copy(camera.quaternion);
            
            // Sway logic
            // ...
        }
    });

    const activeChoice = player.activeSlot === 1 ? player.inventory?.[1] :
                         player.activeSlot === 2 ? player.inventory?.[2] :
                         player.activeSlot === 3 ? player.inventory?.[3] : null; // How is inventory stored?
                         
    // Re-check Player Inventory structure in Java vs JS
    // In Java: Map<Integer, WeaponType>. In JS (from Websocket): object { 1: "AK47", ... } or similar?
    // The player object in GameCanvas isn't strictly typed here, but let's assume inventory is keyed by slot.
    
    // Actually, looking at Player.java, inventory is a Map<Integer, WeaponType>.
    // JSON serialization usually makes it an object: { "1": "AK47", "2": "GLOCK" } or { "1": {name: "AK47", ...} }
    // Let's assume it's an object where keys are slots and values are Weapon objects or strings (Enum name?).
    // In Java it's `Map<Integer, WeaponType>`. WeaponType is an Enum.
    // Default Jackson serialization of Enum is the name string. So { "1": "AK47" }.
    
    const weaponName = player.inventory?.[player.activeSlot]; 
    // Need to handle if inventory is missing or structure is different.
    
    const path = getWeaponPath(weaponName || 'KNIFE'); // Default to knife?

    if(!weaponName && player.activeSlot === 3) return <WeaponModel weaponPath={getWeaponPath('KNIFE')} position={[0.2, -0.3, -0.4]} scale={0.5} rotation={[0, Math.PI, 0]} />;

    // Adjust position based on weapon type?
    let pos: [number, number, number] = [0.15, -0.25, -0.3];
    let scale = 0.5;

    if (weaponName === 'KNIFE') {
        pos = [0.2, -0.2, -0.3];
        scale = 0.4;
    }

    return (
        <group ref={group}>
            {/* Render Viewmodel weapon */}
             <WeaponModel 
                weaponPath={path} 
                position={pos} 
                rotation={[0, Math.PI, 0]} // Face forward
                scale={scale} 
             />
        </group>
    );
}

function BuyMenu({ isOpen, player, onClose, onBuy }: { isOpen: boolean, player: any, onClose: () => void, onBuy: (w: Weapon) => void }) {
    if (!isOpen || !player) return null;

    const availableWeapons = WEAPONS.filter(w => w.team === 'BOTH' || w.team === player.team);

    return (
        <div style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            background: 'rgba(0,0,0,0.9)', padding: '20px', borderRadius: '10px',
            color: 'white', zIndex: 1000, minWidth: '400px',
            border: '2px solid #fbbf24'
        }}>
            <h2 style={{ borderBottom: '1px solid #555', paddingBottom: '10px', marginBottom: '10px' }}>
                BUY MENU <span style={{ float: 'right', color: '#10b981' }}>${player.money}</span>
            </h2>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {availableWeapons.map(w => (
                    <button key={w.name}
                        onClick={() => onBuy(w)}
                        disabled={player.money < w.price}
                        style={{
                            padding: '10px', background: '#374151', border: 'none', borderRadius: '5px',
                            color: player.money < w.price ? '#6b7280' : 'white',
                            cursor: player.money < w.price ? 'not-allowed' : 'pointer',
                            display: 'flex', justifyContent: 'space-between'
                        }}>
                        <span>{w.name}</span>
                        <span>${w.price}</span>
                    </button>
                ))}
            </div>

            <div style={{ marginTop: '20px', textAlign: 'right' }}>
                <button onClick={onClose} style={{
                    padding: '8px 16px', background: '#ef4444', color: 'white',
                    border: 'none', borderRadius: '5px', cursor: 'pointer'
                }}>Close (B)</button>
            </div>
        </div>
    );
}

function BombModel({ position, rotation, onBack = false, scale }: { position?: [number, number, number], rotation?: [number, number, number], onBack?: boolean, scale?: number }) {
    // C4 Style Bomb
    return (
        <group position={position} rotation={rotation ? new THREE.Euler(...rotation) : undefined} scale={scale ?? (onBack ? 0.6 : 0.8)}>
            <mesh castShadow receiveShadow>
                <boxGeometry args={[0.3, 0.1, 0.5]} />
                <meshStandardMaterial color="#3f3f46" /> {/* Dark Grey wrap */}
            </mesh>
            {/* Screen/Keypad */}
            <mesh position={[0, 0.051, 0.1]}>
                <planeGeometry args={[0.2, 0.15]} />
                <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={0.5} />
            </mesh>
            {/* Wires */}
            <mesh position={[0.05, 0.06, -0.1]}>
                <cylinderGeometry args={[0.01, 0.01, 0.2]} />
                <meshStandardMaterial color="red" />
            </mesh>
            <mesh position={[-0.05, 0.06, -0.1]}>
                <cylinderGeometry args={[0.01, 0.01, 0.2]} />
                <meshStandardMaterial color="blue" />
            </mesh>
        </group>
    );
}

function PlayerModel({ player, isLocal, holdingBomb }: { player: any, isLocal: boolean, holdingBomb?: boolean }) {
    const { stompClient, room, setRoom } = useGameStore();

    // Generate color based on team or ID (FFA)
    const color = useMemo(() => {
        if (player.team === 'RED') return '#ef4444';
        if (player.team === 'BLUE') return '#3b82f6';

        // FFA: Consistent random color based on ID
        let hash = 0;
        for (let i = 0; i < player.id.length; i++) {
            hash = player.id.charCodeAt(i) + ((hash << 5) - hash);
        }
        const hue = Math.abs(hash % 360);
        return `hsl(${hue}, 70%, 50%)`;
    }, [player.team, player.id]);

    const darkColor = '#1f2937';

    const group = useRef<THREE.Group>(null);
    const leftArm = useRef<THREE.Mesh>(null);
    const rightArm = useRef<THREE.Mesh>(null);
    const weaponModel = useRef<THREE.Mesh>(null); // To visualize held weapon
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


        // Override for Bomb Holding
        if (holdingBomb) {
            tRightArmRotX = -1.2; 
        } else {
             // Weapon Visual Logic
             if (player.activeSlot === 1) { // Primary
                 // Two-handed hold logic could go here
                 // tLeftArmRotX = -0.5;
             }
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

    // Use server truth for game state (flag) to ensure instant updates, 
    // while keeping local physics for position/rotation.
    const serverPlayer = room?.players[player.id];
    const hasFlag = serverPlayer ? serverPlayer.hasFlag : player.hasFlag;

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

                {/* Weapon Visual */}
                {!holdingBomb && player.activeSlot !== undefined && (
                <mesh ref={weaponModel} position={[0, -0.6, 0.3]} rotation={[1.5, 0, 0]} castShadow>
                         {/* World Model (Third Person) */}
                         <WeaponModel 
                            weaponPath={getWeaponPath(player.inventory?.[player.activeSlot])} 
                            scale={0.4} 
                            position={[0, 0, 0]} 
                            rotation={[-1.5, 0, 0]} // Counteract parent rotation 
                         />
                    </mesh>
                )}

                {/* Bomb in Hand */}
                {holdingBomb && (
                    <group position={[0, -0.6, 0.15]} rotation={[0, 3.14, 1.57]}>
                        <BombModel scale={0.8} />
                    </group>
                )}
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

                {/* Bomb on Back (If has bomb but not holding it OR remote player with bomb) */}
                {player.hasBomb && !holdingBomb && (
                    <BombModel position={[0, 0, 0.1]} rotation={[0, 0, 1.57]} onBack={true} />
                )}

                {/* Captured Flag Visual */}
                {hasFlag && (
                    <group position={[-0.4, -0.2, 0]} rotation={[0, 0, -0.8]}>
                        {/* Pole */}
                        <mesh position={[0, 0.6, 0]}>
                            <cylinderGeometry args={[0.02, 0.02, 1.2]} />
                            <meshStandardMaterial color="#6b7280" />
                        </mesh>
                        {/* Flag Cloth (Enemy Color) */}
                        <mesh position={[0.24, 0.954, 0.035]} rotation={[0, 1.4, 0]}>
                            <boxGeometry args={[0.02, 0.4, 0.5]} />
                            {/* If I am RED, I hold BLUE flag. If I am BLUE, I hold RED flag. */}
                            <meshStandardMaterial
                                color={player.team === 'RED' ? '#3b82f6' : '#ef4444'}
                                emissive={player.team === 'RED' ? '#3b82f6' : '#ef4444'}
                                emissiveIntensity={0.5}
                            />
                        </mesh>
                    </group>
                )}
            </mesh>
        </group>
    );
}



interface Obstacle {
    position: number[];
    size: number[];
    type: string;
    texture?: string;
    rotation?: number[];
}

const OBSTACLES: Obstacle[] = [
    // --- Limites do Mapa (60x60) ---
    { position: [0, 7.5, 30], size: [60, 15, 2], type: 'WALL', texture: 'WALL' }, // Sul
    { position: [0, 7.5, -30], size: [60, 15, 2], type: 'WALL', texture: 'WALL' }, // Norte
    { position: [-30, 7.5, 0], size: [2, 15, 60], type: 'WALL', texture: 'WALL' }, // Oeste
    { position: [30, 7.5, 0], size: [2, 15, 60], type: 'WALL', texture: 'WALL' }, // Leste

    // --- Portões (Stubs) ---
    // Norte
    { position: [-6, 4, -28], size: [1, 8, 6], type: 'WALL', texture: 'WALL' },
    { position: [6, 4, -28], size: [1, 8, 6], type: 'WALL', texture: 'WALL' },
    // Sul
    { position: [-6, 4, 28], size: [1, 8, 6], type: 'WALL', texture: 'WALL' },
    { position: [6, 4, 28], size: [1, 8, 6], type: 'WALL', texture: 'WALL' },

    // --- Centro ---
    // Bloco central grande
    { position: [-3, 4, 1.5], size: [6, 8, 15], type: 'WALL', texture: 'WALL' },

    // --- Setor Noroeste (Superior Esquerdo) ---
    // Barra horizontal superior
    { position: [-0.5, 4, -18.5], size: [17, 8, 1], type: 'WALL', texture: 'WALL' },
    // "T" conectado - vertical
    { position: [-9.5, 4, -15], size: [1, 8, 12], type: 'WALL', texture: 'WALL' },
    { position: [-15.5, 4, -16.5], size: [1, 8, 7.6], type: 'WALL', texture: 'WALL' },
    { position: [-15.5, 4, -3.5], size: [1, 8, 11], type: 'WALL', texture: 'WALL' },
    { position: [-19.8, 4, 1.5], size: [1, 8, 7.5], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
    // Pequena vertical na parede oeste
    { position: [-24.2, 4, -18.5], size: [1, 8, 10.1], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
    { position: [-24.2, 4, -4.5], size: [1, 8, 10.1], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
    { position: [-23.4, 4, -12], size: [1, 8, 6], type: 'WALL', texture: 'WALL' },

    // --- Setor Nordeste (Superior Direito) ---
    // Barra horizontal longa superior
    { position: [21, 4, -20], size: [18, 8, 1.5], type: 'WALL', texture: 'WALL' },
    // Vertical pequena no canto
    { position: [27, 4, -5], size: [1, 8, 8], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },

    { position: [15, 4, -15], size: [1, 8, 6], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
    { position: [4.5, 4, -12.5], size: [1, 8, 15], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },

    { position: [18, 4, -12.5], size: [1, 8, 6], type: 'WALL', texture: 'WALL' },

    { position: [12.3, 4, -7.5], size: [1, 8, 16], type: 'WALL', texture: 'WALL' },

    { position: [15, 4, 0.9], size: [1, 8, 17], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },

    // --- Setor Sudoeste (Inferior Esquerdo) ---
    // Barra horizontal
    { position: [-15, 4, 12], size: [12, 8, 1], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
    { position: [6.4, 4, 13.5], size: [9, 8, 1], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
    // Pequena vertical próxima à parede oeste
    { position: [-27.5, 4, 12], size: [3, 8, 10], type: 'WALL', texture: 'WALL' },

    // --- Setor Sudeste (Inferior Direito) ---
    // "L" invertido
    { position: [12.7, 4, 13], size: [1, 8, 10], type: 'WALL', texture: 'WALL' }, // Vertical
    { position: [17.8, 4, 7.5], size: [11.3, 8, 1], type: 'WALL', texture: 'WALL' }, // Horizontal
    // Vertical extra no canto
    { position: [-4.6, 4, 17.5], size: [1, 8, 21], type: 'WALL', texture: 'WALL', rotation: [0, Math.PI / 2, 0] },
];

const BOMB_ZONES = [
    { name: 'A', minX: -29, maxX: -23.9, minZ: -18, maxZ: -5, color: 'gold' },
    { name: 'B', minX: 12.75, maxX: 17.5, minZ: -14.5, maxZ: 0.48, color: 'gold' }
];

function TexturedObstacle({ obs, textures }: { obs: Obstacle, textures: any }) {
    // Select base texture
    let baseMap = null;
    if (obs.texture === 'WALL') baseMap = textures.wall;
    else if (obs.texture === 'ROOF') baseMap = textures.roof;
    else if (obs.texture === 'FLOOR') baseMap = textures.floor;
    else if (obs.texture === 'DOOR') baseMap = textures.door;
    else if (obs.texture === 'CRATE') baseMap = textures.wood;
    else if (obs.type === 'CRATE') baseMap = textures.wood;
    else if (obs.type === 'WALL') baseMap = textures.wall;

    const materials = useMemo(() => {
        if (!baseMap) {
            const color = obs.type === 'CRATE' ? '#8b4513' : (obs.type === 'PLATFORM' ? '#e6c288' : (obs.type === 'PLANT' ? '#228b22' : '#d2b48c'));
            return <meshStandardMaterial color={color} roughness={0.8} metalness={0.2} />;
        }

        if (obs.texture === 'DOOR') {
            // Door: 1x1 mapping, no tiling
            const texDoor = baseMap.clone();
            texDoor.wrapS = texDoor.wrapT = THREE.ClampToEdgeWrapping;
            texDoor.repeat.set(1, 1);
            texDoor.rotation = 0; // Ensure no rotation

            const matDoor = new THREE.MeshStandardMaterial({ map: texDoor, roughness: 0.8, metalness: 0.2 });
            const matEdge = new THREE.MeshStandardMaterial({ color: '#4a3728', roughness: 0.9 }); // Dark wood for edges
            return matDoor;
        }

        // Tiling logic
        const scale = 0.5;
        const [w, h, d] = obs.size;

        // Clone textures for different faces
        const texFront = baseMap.clone();
        texFront.wrapS = texFront.wrapT = THREE.RepeatWrapping;
        texFront.repeat.set(w * scale, h * scale);

        const texSide = baseMap.clone();
        texSide.wrapS = texSide.wrapT = THREE.RepeatWrapping;
        texSide.repeat.set(d * scale, h * scale);

        const texTop = baseMap.clone();
        texTop.wrapS = texTop.wrapT = THREE.RepeatWrapping;
        texTop.repeat.set(w * scale, d * scale);

        const matFront = new THREE.MeshStandardMaterial({ map: texFront, roughness: 0.8, metalness: 0.2 });
        const matSide = new THREE.MeshStandardMaterial({ map: texSide, roughness: 0.8, metalness: 0.2 });
        const matTop = new THREE.MeshStandardMaterial({ map: texTop, roughness: 0.8, metalness: 0.2 });

        // Order: Right, Left, Top, Bottom, Front, Back
        return [matSide, matSide, matTop, matTop, matFront, matFront];

    }, [baseMap, obs.size, obs.texture, obs.type]);

    return (
        <mesh
            position={obs.position as [number, number, number]}
            rotation={obs.rotation ? (obs.rotation as [number, number, number]) : [0, 0, 0]}
            castShadow
            receiveShadow
            // @ts-ignore
            material={materials}
        >
            <boxGeometry args={obs.size as [number, number, number]} />
        </mesh>
    );
}

function Map() {
    const [wallTex, roofTex, floorTex, doorTex, woodTex] = useLoader(TextureLoader, [
        '/texturas/parede.jpg',
        '/texturas/telhado.jpg',
        '/texturas/chao.jpg',
        '/texturas/porta.png',
        '/texturas/madeira.jpg'
    ]);

    // Configure textures
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;

    const textures = useMemo(() => ({
        wall: wallTex,
        roof: roofTex,
        floor: floorTex,
        door: doorTex,
        wood: woodTex
    }), [wallTex, roofTex, floorTex, doorTex, woodTex]);

    return (
        <group>
            {/* Floor with Grid */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
                <planeGeometry args={[60, 60]} />
                <meshStandardMaterial map={floorTex} roughness={0.9} metalness={0.1} />
            </mesh>

            {/* Obstacles */}
            {OBSTACLES.map((obs, i) => (
                <TexturedObstacle key={i} obs={obs} textures={textures} />
            ))}

            {/* Bomb Zones Indicators */}
            {BOMB_ZONES.map((zone, i) => (
                <mesh key={i} position={[(zone.minX + zone.maxX) / 2, 0.05, (zone.minZ + zone.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[Math.abs(zone.maxX - zone.minX), Math.abs(zone.maxZ - zone.minZ)]} />
                    <meshBasicMaterial color={zone.color} opacity={0.3} transparent side={THREE.DoubleSide} />
                </mesh>
            ))}
            {/* Outline for Bomb Zones */}
            {BOMB_ZONES.map((zone, i) => (
                <lineSegments key={`line-${i}`} position={[(zone.minX + zone.maxX) / 2, 0.06, (zone.minZ + zone.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                    <edgesGeometry args={[new THREE.PlaneGeometry(Math.abs(zone.maxX - zone.minX), Math.abs(zone.maxZ - zone.minZ))]} />
                    <lineBasicMaterial color="yellow" linewidth={2} />
                </lineSegments>
            ))}

        </group>
    );
}

function DroppedBomb() {
    const { room } = useGameStore();
    const ref = useRef<THREE.Group>(null);

    useFrame((state) => {
        if (ref.current && room) {
            ref.current.rotation.y += state.clock.getDelta() * 1;
            ref.current.position.y = room.bombY + 0.5 + Math.sin(state.clock.elapsedTime * 2) * 0.1;
        }
    });

    if (room?.bombStatus !== 'DROPPED' && room?.bombStatus !== 'PLANTED') return null;

    const isPlanted = room.bombStatus === 'PLANTED';

    return (
        <group ref={ref} position={[room.bombX, room.bombY, room.bombZ]}>
            <BombModel scale={0.8} />
            {isPlanted && (
                <pointLight color="red" intensity={2} distance={5} decay={2} />
            )}
            {!isPlanted && (
                <>
                    <pointLight color="red" intensity={2} distance={3} />
                    <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                        <ringGeometry args={[0.4, 0.5, 32]} />
                        <meshBasicMaterial color="red" opacity={0.5} transparent side={THREE.DoubleSide} />
                    </mesh>
                </>
            )}
            {/* Visual beep for planted bomb could be added here in useFrame */}
        </group>
    );
}



function BuyPhaseBarriers() {
    const { room } = useGameStore();

    const texture = useMemo(() => {
        if (typeof document === 'undefined') return null;
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext('2d');
        if (context) {
            // Semi-transparent Cyan Background
            context.fillStyle = 'rgba(0, 50, 50, 0.2)';
            context.fillRect(0, 0, 64, 64);

            // Cyan Stripes
            context.strokeStyle = '#00ffff';
            context.lineWidth = 4;
            context.beginPath();
            // Draw diagonal lines
            for (let i = -64; i < 128; i += 16) {
                context.moveTo(i, 0);
                context.lineTo(i + 64, 64);
            }
            context.stroke();
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(30, 5); // Repeat across the wide barrier
        return tex;
    }, []);

    if (!room?.isBuyPhase) return null;

    return (
        <group>
            {/* South Barrier (Z=22) */}
            <mesh position={[0, 5, 22]}>
                <planeGeometry args={[60, 10]} />
                <meshBasicMaterial map={texture} color="#00ffff" transparent opacity={0.6} side={THREE.DoubleSide} />
            </mesh>
            {/* Floor Line */}
            <mesh position={[0, 0.05, 22]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[60, 0.5]} />
                <meshBasicMaterial color="#00ffff" />
            </mesh>

            {/* North Barrier (Z=-22) */}
            <mesh position={[0, 5, -22]}>
                <planeGeometry args={[60, 10]} />
                <meshBasicMaterial map={texture} color="#00ffff" transparent opacity={0.6} side={THREE.DoubleSide} />
            </mesh>
            {/* Floor Line */}
            <mesh position={[0, 0.05, -22]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[60, 0.5]} />
                <meshBasicMaterial color="#00ffff" />
            </mesh>
        </group>
    );
}

import PauseMenu from './PauseMenu';

function PlayerControls({ isThirdPerson, toggleView, selectedSlot, setSelectedSlot }: { isThirdPerson: boolean, toggleView: () => void, selectedSlot: string, setSelectedSlot: (s: string) => void }) {
    const { player, stompClient, room, settings, interaction, setInteraction } = useGameStore();
    const { camera, gl } = useThree();
    const keys = useRef<{ [key: string]: boolean }>({});
    const lastUpdate = useRef(0);
    const [isLocked, setIsLocked] = useState<boolean>(false);
    const [isBuyOpen, setIsBuyOpen] = useState(false);
    const euler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));

    // Physics State
    const velocity = useRef(new THREE.Vector3(0, 0, 0));
    const isGrounded = useRef(false);
    const PLAYER_HEIGHT = 1.6;
    const PLAYER_RADIUS = 0.3;

    // Continuous Frame Logic for Interaction
    useFrame((state, delta) => {
        if (!player || !room) return;

        const isHoldingE = isLocked && keys.current['KeyE'];

        let newInteraction: { type: 'PLANT' | 'DEFUSE', progress: number } | null = null;

        // Planting Conditions
        // Allow planting if I am on Attack Team
        if (isHoldingE && player.hasBomb && selectedSlot === 'BOMB' && room.bombStatus === 'CARRIED' && player.team === room.attackTeam) {
            const inZone = BOMB_ZONES.some(z =>
                player.x >= z.minX && player.x <= z.maxX &&
                player.z >= z.minZ && player.z <= z.maxZ
            );

            if (inZone) {
                newInteraction = { type: 'PLANT', progress: (interaction?.type === 'PLANT' ? interaction.progress : 0) + delta };
            }
        }

        // Defusing Conditions
        // Allow defusing if I am NOT on Attack Team (Defender)
        else if (isHoldingE && room.bombStatus === 'PLANTED' && player.team !== room.attackTeam) {
            // Check distance to bomb
            const dist = Math.sqrt(
                Math.pow(player.x - room.bombX, 2) +
                Math.pow(player.y - room.bombY, 2) +
                Math.pow(player.z - room.bombZ, 2)
            );

            if (dist < 3.0) {
                newInteraction = { type: 'DEFUSE', progress: (interaction?.type === 'DEFUSE' ? interaction.progress : 0) + delta };
            }
        }

        // Completion Logic
        if (newInteraction) {
            const maxTime = newInteraction.type === 'PLANT' ? 4.0 : 7.0;
            if (newInteraction.progress >= maxTime) {
                // Determine action name based on type
                const action = newInteraction.type === 'PLANT' ? 'PLANT_COMPLETE' : 'DEFUSE_COMPLETE';

                // Only send once (reset interaction)
                stompClient?.publish({
                    destination: `/app/bomb/${room.code}`,
                    body: JSON.stringify({ action: action, playerId: player.id }),
                    headers: { 'content-type': 'application/json' }
                });
                setInteraction(null);
                // Force key release logic to prevent multi-trigger
                keys.current['KeyE'] = false;
            } else {
                setInteraction(newInteraction);
            }
        } else {
            if (interaction) setInteraction(null);
        }
    });

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                e.preventDefault();
            }
            if (e.code === 'F5') {
                e.preventDefault();
                toggleView();
            }
            
            // Buy Menu (B)
            if (e.code === 'KeyB') {
                if (room?.isBuyPhase) {
                    setIsBuyOpen(prev => {
                        const newState = !prev;
                        if (newState) {
                            document.exitPointerLock(); // Free cursor
                        } else {
                            // document.body.requestPointerLock(); // Optional: Re-lock
                        }
                        return newState;
                    });
                }
            }

            // Slot Selection (1, 2, 3)
            if (['1', '2', '3'].includes(e.key)) {
                // Send switch request
                const slot = parseInt(e.key);
                stompClient?.publish({
                    destination: `/app/switch/${room?.code}`,
                    body: JSON.stringify({ playerId: player?.id, slot: slot }),
                    headers: { 'content-type': 'application/json' }
                });
            }
            
            if (e.key === '4') {
                // Only equip if we have it? Visual feedback is better if we can switch even if empty? 
                // No, typically you can only select what you have.
                if (player?.hasBomb) {
                    setSelectedSlot('BOMB');
                }
            }

            // Drop Bomb (Q)
            if (e.code === 'KeyQ') {
                if (selectedSlot === 'BOMB' && player?.hasBomb) {
                    stompClient?.publish({
                        destination: `/app/bomb/${room?.code}`,
                        body: JSON.stringify({ action: 'DROP', playerId: player.id }),
                        headers: { 'content-type': 'application/json' }
                    });
                    setSelectedSlot('GUN'); // Auto switch back
                }
            }

            // Pickup Bomb (F)
            if (e.code === 'KeyF') {
                if (room?.bombStatus === 'DROPPED' && player?.team === 'RED') {
                    stompClient?.publish({
                        destination: `/app/bomb/${room?.code}`,
                        body: JSON.stringify({ action: 'PICKUP', playerId: player.id }),
                        headers: { 'content-type': 'application/json' }
                    });
                }
            }

            // Plant/Defuse Hold Logic (E)
            if (e.code === 'KeyE') {
                // Logic moved to useFrame for continuous holding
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

    // Sync with Server Position (Teleports/Spawns)
    useEffect(() => {
        if (!player || !room || !room.players[player.id]) return;

        const serverPlayer = room.players[player.id];
        const dist = Math.sqrt(
            Math.pow(serverPlayer.x - player.x, 2) +
            Math.pow(serverPlayer.y - player.y, 2) +
            Math.pow(serverPlayer.z - player.z, 2)
        );

        // If server differs significantly (e.g. > 5 units), snap to it.
        // During Buy Phase (Round Reset), be strict (snap if > 0.5) to ensure everyone is at base.
        const threshold = room.isBuyPhase ? 0.5 : 5.0;

        if (dist > threshold) {
            console.log("Teleporting to Server Position", serverPlayer);
            player.x = serverPlayer.x;
            player.y = serverPlayer.y;
            player.z = serverPlayer.z;
            velocity.current.set(0, 0, 0); // Reset physics velocity
        }

        // Sync vital stats
        if (player.hasFlag !== serverPlayer.hasFlag) {
            player.hasFlag = serverPlayer.hasFlag;
        }
        if (player.health !== serverPlayer.health) {
            player.health = serverPlayer.health;
        }
        // Fix: Sync Team assignment from server
        if (player.team !== serverPlayer.team) {
            player.team = serverPlayer.team;
        }
        if (player.hasBomb !== serverPlayer.hasBomb) {
            player.hasBomb = serverPlayer.hasBomb;
        }
    }, [room, player]);

    useFrame((state, delta) => {
        // Allow physics to run even if not locked (so we fall), but ignore inputs.
        if (!player || !room) return;

        // --- Physics Constants ---
        const GRAVITY = 40;
        const JUMP_FORCE = 12;

        // Only process control inputs if locked
        const isCrouching = isLocked && keys.current['ControlLeft'];
        const isSprinting = isLocked && keys.current['ShiftLeft'] && !isCrouching;

        const MOVE_SPEED = isCrouching ? 3 : (isSprinting ? 8 : 5);
        const CAMERA_HEIGHT = isCrouching ? 1.0 : 1.45;

        // --- Safety: Cap Delta to prevent huge jumps (e.g. tab switch) ---
        const safeDelta = Math.min(delta, 0.1);

        // --- Movement Input ---
        const direction = new THREE.Vector3();

        if (isLocked) {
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
                .multiplyScalar(MOVE_SPEED * safeDelta)
                .applyEuler(new THREE.Euler(0, euler.current.y, 0)); // Move relative to raw Yaw input
        }

        // --- Apply Gravity ---
        if (isGrounded.current) {
            if (isLocked && keys.current['Space']) {
                velocity.current.y = JUMP_FORCE;
                isGrounded.current = false;
            } else {
                velocity.current.y = 0;
            }
        } else {
            velocity.current.y -= GRAVITY * safeDelta;
        }

        // --- Collision Detection (AABB) ---
        const oldPos = new THREE.Vector3(player.x, player.y, player.z);
        const newPos = oldPos.clone();

        // X Movement
        newPos.x += direction.x;
        let hitObsX = getCollidingObstacle(newPos);
        if (hitObsX) {
            // Try to step up
            const height = getObstacleHeightAt(hitObsX, newPos.x, newPos.z);
            // Reduced tolerance from 1.2 to 0.6 to prevent climbing tall walls
            if (height !== null && height - oldPos.y <= 0.6 && height >= oldPos.y - 0.5) {
                newPos.y = height;
            } else {
                newPos.x = oldPos.x; // Revert X
            }
        }

        // Z Movement
        newPos.z += direction.z;
        let hitObsZ = getCollidingObstacle(newPos);
        if (hitObsZ) {
            // Try to step up
            const height = getObstacleHeightAt(hitObsZ, newPos.x, newPos.z);
            // Reduced tolerance from 1.2 to 0.6
            if (height !== null && height - oldPos.y <= 0.6 && height >= oldPos.y - 0.5) {
                newPos.y = height;
            } else {
                newPos.z = oldPos.z; // Revert Z
            }
        }

        // Y Movement (Gravity/Jump)
        // Only apply gravity if we didn't just step up onto something
        // (If we stepped up, we are grounded)

        if (!isGrounded.current) {
            newPos.y += velocity.current.y * safeDelta;
        } else {
            // If we are grounded, we might be walking down a slope.
            // Apply a small downward force to stick to the ramp
            newPos.y -= 10 * safeDelta;
        }

        // Ground Check Logic
        let onGround = false;

        // 1. Check Floor
        if (newPos.y <= 0) {
            newPos.y = 0;
            onGround = true;
            velocity.current.y = 0;
        } else {
            // 2. Check Obstacles (Falling / Landing)
            // We check if we are inside or just above an obstacle
            // CRITICAL FIX: Only snap to ground if we are NOT jumping (velocity <= 0)
            if (velocity.current.y <= 0) {
                const hitObs = getCollidingObstacle(newPos);
                if (hitObs) {
                    const height = getObstacleHeightAt(hitObs, newPos.x, newPos.z);
                    if (height !== null) {
                        // If we are close to the top, snap
                        if (Math.abs(newPos.y - height) < 1.0) { // Tolerance
                            newPos.y = height;
                            onGround = true;
                            velocity.current.y = 0;
                        }
                    }
                } else {
                    // 3. Probe down for slopes when walking down
                    const probePos = newPos.clone();
                    probePos.y -= 0.5; // Look down
                    const groundObs = getCollidingObstacle(probePos);
                    if (groundObs) {
                        const height = getObstacleHeightAt(groundObs, newPos.x, newPos.z);
                        if (height !== null && Math.abs(newPos.y - height) < 0.6) {
                            newPos.y = height;
                            onGround = true;
                            velocity.current.y = 0;
                        }
                    }
                }
            }
        }

        isGrounded.current = onGround;

        // Safety Net
        if (newPos.y < -10) {
            newPos.set(0, 2, 10);
            velocity.current.set(0, 0, 0);
        }

        // --- Collision Resolution (Push Out) ---
        // This ensures that even if we spawned inside or glitched in, we get pushed out.
        resolveCollision(newPos);

        // --- Enforce Map Boundaries (Client Side) - FINAL CHECK ---
        // Moved to end to ensure no movement pushes us out
        newPos.x = Math.max(-29, Math.min(29, newPos.x));
        newPos.z = Math.max(-29, Math.min(29, newPos.z));

        // DEBUG: Check for large jumps
        if (Math.abs(newPos.z - 48) < 1.0) {
            console.warn("[CLIENT PHYSICS] Player is at Z=48!", newPos);
        }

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
            const pos = player;
            // Pickup Red Flag (by Blue Team) - South Base
            if (player.team === 'BLUE' && !room.redFlagCarrierId &&
                pos.x > -2 && pos.x < 2 && pos.z > 26 && pos.z < 30) {
                stompClient.publish({
                    destination: `/app/flag/${room.code}`,
                    body: JSON.stringify({ action: 'PICKUP_RED', playerId: player.id }),
                    headers: { 'content-type': 'application/json' }
                });
            }

            // Pickup Blue Flag (by Red Team) - North Base
            if (player.team === 'RED' && !room.blueFlagCarrierId &&
                pos.x > -2 && pos.x < 2 && pos.z > -30 && pos.z < -26) {
                stompClient.publish({
                    destination: `/app/flag/${room.code}`,
                    body: JSON.stringify({ action: 'PICKUP_BLUE', playerId: player.id }),
                    headers: { 'content-type': 'application/json' }
                });
            }

            // Capture (Bring Opponent Flag to Own Base)
            // Capture (Bring Opponent Flag to Own Base)
            if (player.hasFlag) {
                // Red Team Captures at Red Base (South) - Visual at (0, 28)
                // Check distance < 3
                if (player.team === 'RED') {
                    const dist = Math.sqrt(Math.pow(pos.x - 0, 2) + Math.pow(pos.z - 28, 2));
                    if (dist < 3.0) {
                        stompClient.publish({
                            destination: `/app/flag/${room.code}`,
                            body: JSON.stringify({ action: 'CAPTURE', playerId: player.id }),
                            headers: { 'content-type': 'application/json' }
                        });
                    }
                }
                // Blue Team Captures at Blue Base (North) - Visual at (0, -28)
                if (player.team === 'BLUE') {
                    const dist = Math.sqrt(Math.pow(pos.x - 0, 2) + Math.pow(pos.z - (-28), 2));
                    if (dist < 3.0) {
                        stompClient.publish({
                            destination: `/app/flag/${room.code}`,
                            body: JSON.stringify({ action: 'CAPTURE', playerId: player.id }),
                            headers: { 'content-type': 'application/json' }
                        });
                    }
                }
            }
        }

        // Send update to server (throttled)
        const now = Date.now();
        if (now - lastUpdate.current > 50) { // 20 updates per second
            player.rotationY = euler.current.y; // Sync rotation
            stompClient.publish({
                destination: `/app/move/${room.code}`,
                body: JSON.stringify({ ...player, holdingBomb: selectedSlot === 'BOMB' }),
                headers: { 'content-type': 'application/json' }
            });
            lastUpdate.current = now;
        }
    });

    function checkCollision(pos: THREE.Vector3) {
        return getCollidingObstacle(pos) !== null;
    }

    function getCollidingObstacle(pos: THREE.Vector3): Obstacle | null {
        const PLAYER_HEIGHT = 2.0;

        for (const obs of OBSTACLES) {
            // Transform Player Position to Local Space of the Obstacle
            let localPos = pos.clone().sub(new THREE.Vector3(obs.position[0], obs.position[1], obs.position[2]));

            let inverseRotation = new THREE.Euler(0, 0, 0);
            if (obs.rotation) {
                inverseRotation = new THREE.Euler(-obs.rotation[0], -obs.rotation[1], -obs.rotation[2]);
                localPos.applyEuler(inverseRotation);
            }

            const halfSize = [obs.size[0] / 2, obs.size[1] / 2, obs.size[2] / 2];

            // 1. Check if we are "On Top" (Feet above top surface)
            // If so, we ignore collision to allow walking on it.
            // We use a small margin (0.05) to keep the player "grounded" just below the surface in physics terms.
            if (localPos.y >= halfSize[1] - 0.05) continue;

            // 2. Calculate Player Body AABB in Local Space
            // We approximate the player as a line segment from Feet to Head.
            // We need to transform the "Up" vector (0,1,0) to local space to know where the head is.
            const localUp = new THREE.Vector3(0, 1, 0);
            if (obs.rotation) {
                localUp.applyEuler(inverseRotation);
            }
            localUp.multiplyScalar(PLAYER_HEIGHT);

            const localHead = localPos.clone().add(localUp);

            // Build Player AABB (Min/Max)
            const min = new THREE.Vector3(
                Math.min(localPos.x, localHead.x) - PLAYER_RADIUS,
                Math.min(localPos.y, localHead.y),
                Math.min(localPos.z, localHead.z) - PLAYER_RADIUS
            );
            const max = new THREE.Vector3(
                Math.max(localPos.x, localHead.x) + PLAYER_RADIUS,
                Math.max(localPos.y, localHead.y),
                Math.max(localPos.z, localHead.z) + PLAYER_RADIUS
            );

            // 3. Check AABB Overlap
            // Obstacle AABB is [-halfSize, +halfSize]
            if (max.x > -halfSize[0] && min.x < halfSize[0] &&
                max.y > -halfSize[1] && min.y < halfSize[1] &&
                max.z > -halfSize[2] && min.z < halfSize[2]) {
                return obs;
            }
        }
        for (const obs of OBSTACLES) {
            // Transform Player Position to Local Space ...
            // (Existing logic inside loop is mostly unchanged but I can't easily injection into loop start without replacing whole loop)
            // Easier: Checks regular obstacles first. Then check barriers.

            // ... (I'll replace the return null at the end with the new logic)
        }

        // Buy Phase Barriers
        if (room?.isBuyPhase && player?.team) {
            const isAttacker = player.team === room.attackTeam;
            // Attackers (South, Z=25) -> Blocked from going North (Z < 15)
            // Defenders (North, Z=-25) -> Blocked from going South (Z > -15)

            if (isAttacker) {
                // Wall at Z=22 (South Limit). Player is at Z > 22.
                if (pos.z - 0.4 < 22) {
                    return { position: [0, 2, 21], size: [200, 10, 2], type: 'WALL', rotation: [0, 0, 0] };
                }
            } else {
                // Wall at Z=-22 (North Limit). Player is at Z < -22.
                if (pos.z + 0.4 > -22) {
                    return { position: [0, 2, -21], size: [200, 10, 2], type: 'WALL', rotation: [0, 0, 0] };
                }
            }
        }

        return null; // Original return null logic comes here check above.
        // Wait, I need to match the indentation and structure.
        // I will replace the END of the function.

    }

    function resolveCollision(pos: THREE.Vector3) {
        const PLAYER_HEIGHT = 2.0;

        for (const obs of OBSTACLES) {
            // Transform Player Position to Local Space of the Obstacle
            let localPos = pos.clone().sub(new THREE.Vector3(obs.position[0], obs.position[1], obs.position[2]));

            let inverseRotation = new THREE.Euler(0, 0, 0);
            if (obs.rotation) {
                inverseRotation = new THREE.Euler(-obs.rotation[0], -obs.rotation[1], -obs.rotation[2]);
                localPos.applyEuler(inverseRotation);
            }

            const halfSize = [obs.size[0] / 2, obs.size[1] / 2, obs.size[2] / 2];

            // 1. Check if we are "On Top" (Feet above top surface)
            if (localPos.y >= halfSize[1] - 0.05) continue;

            // 2. Calculate Player Body AABB in Local Space
            const localUp = new THREE.Vector3(0, 1, 0);
            if (obs.rotation) {
                localUp.applyEuler(inverseRotation);
            }
            localUp.multiplyScalar(PLAYER_HEIGHT);

            const localHead = localPos.clone().add(localUp);

            // Build Player AABB (Min/Max)
            const min = new THREE.Vector3(
                Math.min(localPos.x, localHead.x) - PLAYER_RADIUS,
                Math.min(localPos.y, localHead.y),
                Math.min(localPos.z, localHead.z) - PLAYER_RADIUS
            );
            const max = new THREE.Vector3(
                Math.max(localPos.x, localHead.x) + PLAYER_RADIUS,
                Math.max(localPos.y, localHead.y),
                Math.max(localPos.z, localHead.z) + PLAYER_RADIUS
            );

            // 3. Check AABB Overlap
            if (max.x > -halfSize[0] && min.x < halfSize[0] &&
                max.y > -halfSize[1] && min.y < halfSize[1] &&
                max.z > -halfSize[2] && min.z < halfSize[2]) {

                // Calculate Penetration Depth
                const penX1 = max.x - (-halfSize[0]);
                const penX2 = halfSize[0] - min.x;
                const penY1 = max.y - (-halfSize[1]);
                const penY2 = halfSize[1] - min.y;
                const penZ1 = max.z - (-halfSize[2]);
                const penZ2 = halfSize[2] - min.z;

                const minPenX = Math.min(penX1, penX2);
                const minPenY = Math.min(penY1, penY2);
                const minPenZ = Math.min(penZ1, penZ2);

                // Determine smallest penetration axis (easiest way out)
                let correction = new THREE.Vector3();

                // Bias towards horizontal push-out unless Y is significantly smaller
                // because we usually don't want to pop up/down through walls unless we are really shallow.
                if (minPenY < minPenX && minPenY < minPenZ && minPenY < 0.5) {
                    // Vertical resolution (e.g. pop up)
                    correction.y = (penY1 < penY2) ? -minPenY : minPenY;
                } else if (minPenX < minPenZ) {
                     // X resolution
                    correction.x = (penX1 < penX2) ? -minPenX : minPenX;
                } else {
                    // Z resolution
                    correction.z = (penZ1 < penZ2) ? -minPenZ : minPenZ;
                }
                
                // Transform correction back to World Space
                if (obs.rotation) {
                     const obsRot = new THREE.Euler(obs.rotation[0], obs.rotation[1], obs.rotation[2]);
                     correction.applyEuler(obsRot);
                }
                
                // Apply Correction
                pos.add(correction);
            }
        }
    }

    function getObstacleHeightAt(obs: any, x: number, z: number) {
        const obsPos = new THREE.Vector3(obs.position[0], obs.position[1], obs.position[2]);
        const obsRot = new THREE.Euler(obs.rotation?.[0] || 0, obs.rotation?.[1] || 0, obs.rotation?.[2] || 0);

        const rayOrigin = new THREE.Vector3(x, 1000, z);
        const rayDir = new THREE.Vector3(0, -1, 0);

        const invRot = new THREE.Euler(-obsRot.x, -obsRot.y, -obsRot.z, 'ZYX');

        const localOrigin = rayOrigin.clone().sub(obsPos).applyEuler(invRot);
        const localDir = rayDir.clone().applyEuler(invRot).normalize();

        const halfHeight = obs.size[1] / 2;

        if (Math.abs(localDir.y) < 0.001) return null;

        const t = (halfHeight - localOrigin.y) / localDir.y;

        if (t < 0) return null;

        const localIntersect = localOrigin.clone().add(localDir.multiplyScalar(t));

        const halfSize = [obs.size[0] / 2, obs.size[1] / 2, obs.size[2] / 2];
        if (Math.abs(localIntersect.x) <= halfSize[0] + 0.4 &&
            Math.abs(localIntersect.z) <= halfSize[2] + 0.4) {

            const worldIntersect = localIntersect.applyEuler(obsRot).add(obsPos);
            return worldIntersect.y;
        }

        return null;
    }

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

function Flag({ team, position, rotation }: { team: string, position: [number, number, number], rotation?: [number, number, number] }) {
    const ref = useRef<THREE.Group>(null);
    const color = team === 'RED' ? '#ef4444' : '#3b82f6';

    useFrame((state) => {
        if (ref.current) {
            // Gentle wave effect
            ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.1;
        }
    });

    return (
        <group position={position} rotation={rotation ? new THREE.Euler(...rotation) : undefined}>
            <group ref={ref}>
                {/* Pole */}
                <mesh position={[0, 1.5, 0]} castShadow>
                    <cylinderGeometry args={[0.04, 0.04, 3]} />
                    <meshStandardMaterial color="#4b5563" roughness={0.5} />
                </mesh>
                {/* Flag Cloth */}
                <mesh position={[0, 2.4, 0.6]} castShadow>
                    <boxGeometry args={[0.05, 0.8, 1.2]} />
                    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.2} roughness={0.3} />
                </mesh>
                {/* Top Knob */}
                <mesh position={[0, 3, 0]}>
                    <sphereGeometry args={[0.08]} />
                    <meshStandardMaterial color="#fbbf24" metalness={1} roughness={0.2} />
                </mesh>
            </group>
            {/* Base Light */}
            <pointLight distance={5} intensity={1} color={color} position={[0, 2, 0]} />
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
            <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[1.8, 2, 32]} />
                <meshBasicMaterial color={team === 'RED' ? 'red' : 'blue'} />
            </mesh>
        </group>
    );
}
export default function GameCanvas() {
    const { room, player, stompClient, interaction } = useGameStore();
    const [paused, setPaused] = useState(false);
    const [isThirdPerson, setIsThirdPerson] = useState(false);
    const [expandedMinimap, setExpandedMinimap] = useState(false);
    const [showDebug, setShowDebug] = useState(false);
    const [selectedSlot, setSelectedSlot] = useState('GUN'); // 'GUN', 'BOMB'
    const [isBuyOpen, setIsBuyOpen] = useState(false);

    // Auto-unequip bomb if lost
    useEffect(() => {
        if (!player?.hasBomb && selectedSlot === 'BOMB') {
            setSelectedSlot('GUN');
        }
    }, [player?.hasBomb, selectedSlot]);

    // Timer Logic
    const [timeLeft, setTimeLeft] = useState(0);

    useEffect(() => {
        if (!room?.roundEndTime) return;
        const interval = setInterval(() => {
            const now = Date.now();
            const diff = Math.max(0, Math.ceil((room.roundEndTime! - now) / 1000));
            setTimeLeft(diff);
        }, 500); // 500ms for smoother updates
        return () => clearInterval(interval);
    }, [room?.roundEndTime]);

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const handleResume = () => {
        setPaused(false);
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
                    } else {
                        document.documentElement.requestFullscreen().catch(() => { });
                    }
                    return newPaused;
                });
            }
            if (e.ctrlKey && (
                ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) ||
                ['w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)
            )) {
                e.preventDefault();
            }
            if (e.code === 'KeyM') {
                setExpandedMinimap(true);
            }
            if (e.code === 'KeyB') {
                const currentRoom = useGameStore.getState().room;
                if (currentRoom?.isBuyPhase) {
                    setIsBuyOpen(prev => {
                        const newState = !prev;
                        if (newState) {
                            document.exitPointerLock();
                        } else {
                            const canvas = document.querySelector('canvas');
                            canvas?.requestPointerLock();
                        }
                        return newState;
                    });
                }
            }
            if (e.code === 'F3') {
                e.preventDefault();
                setShowDebug(prev => !prev);
            }
        };
        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'KeyM') {
                setExpandedMinimap(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown, { capture: true });
        window.addEventListener('keyup', handleKeyUp, { capture: true });
        return () => {
            window.removeEventListener('keydown', handleKeyDown, { capture: true });
            window.removeEventListener('keyup', handleKeyUp, { capture: true });
        };
    }, []);

    // Ensure Room Subscription is Active
    useEffect(() => {
        if (!stompClient || !room || !player) return;

        // If we are already subscribed (from Lobby), we might want to keep it.
        // But to be safe, we add a listener here or verify. 
        // StompJS allows multiple subscriptions.

        console.log("Subscribing to room updates in GameCanvas for:", room.code);
        const sub = stompClient.subscribe(`/topic/room/${room.code}`, (msg: any) => {
            const updated = JSON.parse(msg.body);
            if (updated.deleted) {
                useGameStore.setState({ room: null });
                return;
            }
            // Optimization: Only update if changed? Zustand handles this partly.
            // setRoom(updated); // This is imported via useGameStore()
            // Using the store setter directly
            useGameStore.setState({ room: updated });
        });

        return () => sub.unsubscribe();
    }, [stompClient, room?.code]);

    return (
        <div id="game-canvas" className="w-full h-full">
            {isBuyOpen && player && (
                 <BuyMenu
                     isOpen={isBuyOpen}
                     player={player}
                     onClose={() => { setIsBuyOpen(false); document.body.requestPointerLock(); }}
                     onBuy={(w) => {
                         stompClient?.publish({
                             destination: `/app/buy/${room?.code}`,
                             body: JSON.stringify({ playerId: player.id, itemName: w.name }),
                             headers: { 'content-type': 'application/json' }
                         });
                     }}
                 />
            )}
            {paused && <PauseMenu onResume={handleResume} />}

            {/* Winner Overlay */}
            {room?.winner && (
                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-50 animate-in fade-in duration-500">
                    <h1 className="text-6xl font-black text-white mb-4 drop-shadow-[0_0_15px_rgba(255,255,255,0.5)] tracking-wider">
                        VICTORY
                    </h1>
                    <div className={`text-8xl font-black mb-8 ${room.winner === 'RED' ? 'text-red-500 drop-shadow-[0_0_30px_rgba(239,68,68,0.8)]' : 'text-blue-500 drop-shadow-[0_0_30px_rgba(59,130,246,0.8)]'}`}>
                        {room.winner} TEAM
                    </div>
                    <p className="text-white/70 text-xl animate-pulse">Returning to Lobby...</p>
                </div>
            )}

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

                {/* Buy Phase / Round Timer Display */}
                {room && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/70 px-6 py-2 rounded-lg border border-white/20">
                        {room.isBuyPhase ? (
                            <div className="text-center">
                                <span className="block text-sm text-yellow-400 font-bold tracking-widest uppercase mb-1">Buy Time</span>
                                <span className="text-4xl font-mono text-white font-black">
                                    {Math.max(0, Math.ceil((room.buyPhaseEndTime! - Date.now()) / 1000))}
                                </span>
                            </div>
                        ) : (
                            room.roundEndTime && (
                                <div className="text-4xl font-mono text-white font-black tracking-wider">
                                    {(() => {
                                        const left = Math.max(0, Math.ceil((room.roundEndTime - Date.now()) / 1000));
                                        const m = Math.floor(left / 60);
                                        const s = left % 60;
                                        return `${m}:${s.toString().padStart(2, '0')}`;
                                    })()}
                                </div>
                            )
                        )}
                    </div>
                )}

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

            {/* Interaction Progress Bar */}
            {interaction && (
                <div className="absolute top-1/4 left-1/2 transform -translate-x-1/2 w-64 h-8 bg-black/80 border-2 border-white/50 rounded-lg overflow-hidden z-50">
                    <div
                        className={`h-full ${interaction.type === 'PLANT' ? 'bg-yellow-500' : 'bg-blue-500'} transition-all duration-100 ease-linear`}
                        style={{ width: `${(interaction.progress / (interaction.type === 'PLANT' ? 4.0 : 7.0)) * 100}%` }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center text-white font-bold drop-shadow-md">
                        {interaction.type === 'PLANT' ? 'ARMING C4...' : 'DEFUSING...'}
                    </div>
                </div>
            )}

            {/* Bomb Planted Notification */}
            {room?.bombStatus === 'PLANTED' && (
                <div className="absolute top-10 left-1/2 transform -translate-x-1/2 flex flex-col items-center z-40">
                    <div className="bg-red-600/90 text-white px-8 py-3 rounded-xl font-black text-2xl animate-pulse shadow-lg border-2 border-red-400">
                        ⚠️ C4 PLANTED ⚠️
                    </div>
                    {/* Timer Countdown (Visual Estimate since server controls real timer) */}
                    {/* We could sync this if we sent timestamp, for now just show warning */}
                    <div className="text-red-500 font-mono text-xl mt-2 font-bold drop-shadow-md bg-black/50 px-2 rounded">
                        EXPLOSION IMMINENT
                    </div>
                </div>
            )}

            {showDebug && player && (
                <div className="absolute top-20 left-4 bg-black/70 text-green-400 font-mono p-2 rounded border border-green-500/30 z-50 text-sm pointer-events-none">
                    <div>X: {player.x.toFixed(2)}</div>
                    <div>Y: {player.y.toFixed(2)}</div>
                    <div>Z: {player.z.toFixed(2)}</div>
                    <div>RotY: {player.rotationY?.toFixed(2)}</div>
                </div>
            )}

            <div className="absolute bottom-4 left-4 text-white/50 text-sm z-10">
                WASD to Move • Mouse to Look • F5 View • ESC to Pause • F3 Debug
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
                <Suspense fallback={null}>
                    <Map />
                    <BuyPhaseBarriers />
                    <DroppedBomb />
                </Suspense>

                {
                    room?.gameMode === 'CTF' && (
                        <>
                            {!room.redFlagCarrierId && <Flag team="RED" position={[0, 0, 28]} rotation={[0, Math.PI, 0]} />}
                            {!room.blueFlagCarrierId && <Flag team="BLUE" position={[0, 0, -28]} />}

                            <Base team="RED" position={[0, 0.1, 28]} />
                            <Base team="BLUE" position={[0, 0.1, -28]} />
                        </>
                    )
                }
                {
                    room && Object.values(room.players).map((p: any) => (
                        (p.id !== player?.id || isThirdPerson) &&
                        <PlayerModel
                            key={p.id}
                            player={p.id === player?.id ? player : p}
                            isLocal={p.id === player?.id}
                            holdingBomb={p.id === player?.id ? (selectedSlot === 'BOMB') : p.holdingBomb}
                        />
                    ))
                }

                <PlayerControls isThirdPerson={isThirdPerson} toggleView={() => setIsThirdPerson(prev => !prev)} selectedSlot={selectedSlot} setSelectedSlot={setSelectedSlot} />
                {!isThirdPerson && player && <ViewModel player={player} />}
                <SoftShadows />
                <Tracers />
            </Canvas>

            {/* Crosshair */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="9" y="0" width="2" height="20" fill="white" fillOpacity="0.8" style={{ filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / 0.3))' }} />
                    <rect x="0" y="9" width="20" height="2" fill="white" fillOpacity="0.8" style={{ filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / 0.3))' }} />
                </svg>
            </div>

            <Scoreboard />
            <Minimap expanded={expandedMinimap} />
        </div>
    );
}

function Tracers() {
    const { stompClient, room } = useGameStore();
    const [tracers, setTracers] = useState<{ id: string, start: THREE.Vector3, end: THREE.Vector3, timestamp: number }[]>([]);

    useEffect(() => {
        if (!stompClient || !room) return;

        const sub = stompClient.subscribe(`/topic/shoot/${room.code}`, (msg: any) => {
            const data = JSON.parse(msg.body);
            const start = new THREE.Vector3(data.origin.x, data.origin.y, data.origin.z);
            const end = new THREE.Vector3(data.target.x, data.target.y, data.target.z);
            setTracers(prev => [...prev, { id: Math.random().toString(), start, end, timestamp: Date.now() }]);
        });

        return () => sub.unsubscribe();
    }, [stompClient, room]);

    useFrame(() => {
        const now = Date.now();
        setTracers(prev => prev.filter(t => now - t.timestamp < 100));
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

function Minimap({ expanded }: { expanded: boolean }) {
    const { room, player } = useGameStore();
    if (!room || !player) return null;

    // Map Settings
    const MAP_SIZE = 60; // World Units
    const UI_SIZE = expanded ? 600 : 200; // Pixels
    const SCALE = UI_SIZE / MAP_SIZE;

    // Transform World (X, Z) to UI (Left, Top)
    const worldToMinimap = (x: number, z: number) => {
        const uiX = (x + MAP_SIZE / 2) * SCALE;
        const uiY = (z + MAP_SIZE / 2) * SCALE;
        return { left: uiX, top: uiY };
    };

    const containerClass = expanded
        ? "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-black/90 border-4 border-white/30 rounded-xl z-50 shadow-2xl backdrop-blur-md"
        : "absolute bottom-4 right-4 w-[200px] h-[200px] bg-black/80 border-2 border-white/20 rounded-lg z-40 shadow-xl backdrop-blur-sm opacity-90";

    return (
        <div className={`${containerClass} overflow-hidden transition-all duration-200 ease-in-out`}>
            {/* Grid / Background */}
            <div className="absolute inset-0 opacity-20"
                style={{
                    backgroundImage: 'linear-gradient(#444 1px, transparent 1px), linear-gradient(90deg, #444 1px, transparent 1px)',
                    backgroundSize: expanded ? '60px 60px' : '20px 20px'
                }}
            />

            {/* Obstacles */}
            {OBSTACLES.map((obs, i) => {
                const w = obs.size[0] * SCALE;
                const h = obs.size[2] * SCALE;
                const { left, top } = worldToMinimap(obs.position[0], obs.position[2]);

                // Rotated logic is complex for simple div 2d, usually just box approximations or advanced canvas.
                // For walls, we just show blocks.
                // If rotated 90deg, swap w/h logic is handled by THREE usually but here we need custom.
                // simplified:
                const isRotated = obs.rotation && obs.rotation[1] !== 0;
                const finalW = isRotated ? h : w;
                const finalH = isRotated ? w : h;

                return (
                    <div key={i}
                        className="absolute bg-gray-500"
                        style={{
                            left: left - finalW / 2,
                            top: top - finalH / 2,
                            width: finalW,
                            height: finalH,
                        }}
                    />
                );
            })}

            {/* Buy Phase Barriers on Minimap */}
            {room.isBuyPhase && (
                <>
                    {/* South Barrier (Z=22) */}
                    <div className="absolute"
                        style={{
                            left: worldToMinimap(0, 22).left - (60 * SCALE) / 2,
                            top: worldToMinimap(0, 22).top - (2 * SCALE) / 2,
                            width: 60 * SCALE,
                            height: 2 * SCALE,
                            background: 'repeating-linear-gradient(45deg, rgba(0,255,255,0.5), rgba(0,255,255,0.5) 2px, transparent 2px, transparent 4px)',
                            border: '1px solid cyan'
                        }}
                    />
                    {/* North Barrier (Z=-22) */}
                    <div className="absolute"
                        style={{
                            left: worldToMinimap(0, -22).left - (60 * SCALE) / 2,
                            top: worldToMinimap(0, -22).top - (2 * SCALE) / 2,
                            width: 60 * SCALE,
                            height: 2 * SCALE,
                            background: 'repeating-linear-gradient(45deg, rgba(0,255,255,0.5), rgba(0,255,255,0.5) 2px, transparent 2px, transparent 4px)',
                            border: '1px solid cyan'
                        }}
                    />
                </>
            )}

            {/* Bomb Zones */}
            {BOMB_ZONES.map((zone, i) => {
                const w = (zone.maxX - zone.minX) * SCALE;
                const h = (zone.maxZ - zone.minZ) * SCALE;
                const centerX = (zone.minX + zone.maxX) / 2;
                const centerZ = (zone.minZ + zone.maxZ) / 2;
                const { left, top } = worldToMinimap(centerX, centerZ);

                return (
                    <div key={`zone-${i}`}
                        className="absolute bg-yellow-500/30 border border-yellow-500/50 flex items-center justify-center text-[10px] text-yellow-300 font-bold"
                        style={{
                            left: left - w / 2,
                            top: top - h / 2,
                            width: w,
                            height: h,
                        }}
                    >
                        {zone.name}
                    </div>
                );
            })}


            {/* Players */}
            {Object.values(room.players).map((p: any) => {
                const isMe = p.id === player.id;
                const isTeammate = room.gameMode !== 'FFA' && p.team === player.team;

                // Hide enemies (unless FFA and it's me)
                if (!isMe && !isTeammate) return null;

                const color = isMe ? 'bg-green-500' : (isTeammate ? 'bg-blue-500' : 'bg-red-500'); // Teammate color logic might need fix if teams swap visually, but usually blue=ally red=enemy is standard.
                // Actually, let's keep simple: Teammates always Blue/Green? Or keep Team Colors?
                // User said "show only teammates". Let's keep original colors but filter visibility.

                const pos = worldToMinimap(p.x, p.z);
                const size = expanded ? 'w-5 h-5' : 'w-3 h-3';

                return (
                    <div
                        key={p.id}
                        className={`absolute ${size} rounded-full border border-white shadow-sm transform -translate-x-1/2 -translate-y-1/2 ${color} z-10`}
                        style={{
                            left: pos.left,
                            top: pos.top,
                        }}
                    >
                        {/* Direction Arrow */}
                        <div
                            className="absolute top-1/2 left-1/2 w-0 h-0 border-l-[3px] border-r-[3px] border-b-[6px] border-l-transparent border-r-transparent border-b-white transform origin-center z-20"
                            style={{
                                transform: `translate(-50%, -50%) rotate(${-p.rotationY}rad) translateY(-${expanded ? 10 : 8}px)`
                            }}
                        />
                    </div>
                );
            })}

            {/* Labels */}
            <div className="absolute top-1 left-1/2 -translate-x-1/2 text-[10px] text-white/50 font-mono">NORTH</div>
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] text-white/50 font-mono">SOUTH</div>
            <div className="absolute left-1 top-1/2 -translate-y-1/2 text-[10px] text-white/50 font-mono -rotate-90">WEST</div>
            <div className="absolute right-1 top-1/2 -translate-y-1/2 text-[10px] text-white/50 font-mono rotate-90">EAST</div>
        </div>
    );
}
