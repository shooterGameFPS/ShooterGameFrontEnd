
import React, { Suspense, useEffect } from "react";
import { useGLTF } from "@react-three/drei";
import { ThreeElements } from "@react-three/fiber";
import * as THREE from "three";

type WeaponModelProps = ThreeElements['group'] & {
    weaponPath?: string;
    fallbackColor?: string;
    scale?: number;
};

export function WeaponModel({ weaponPath, fallbackColor = "gray", scale = 1, ...props }: WeaponModelProps) {
    const [fileExists, setFileExists] = React.useState<boolean | null>(null);

    useEffect(() => {
        if (!weaponPath) {
            setFileExists(false);
            return;
        }

        // Check if file exists before trying to load it with R3F (which crashes on 404)
        const checkFile = async () => {
            try {
                const response = await fetch(weaponPath, { method: 'HEAD' });
                if (response.ok) {
                    setFileExists(true);
                    // Preload only if it exists
                    useGLTF.preload(weaponPath);
                } else {
                    console.warn(`[WeaponModel] Missing asset: ${weaponPath}`);
                    setFileExists(false);
                }
            } catch (e) {
                console.warn(`[WeaponModel] Error checking asset: ${weaponPath}`, e);
                setFileExists(false);
            }
        };

        checkFile();
    }, [weaponPath]);

    // Conditional loading component
    const GltfModel = ({ path }: { path: string }) => {
        const { scene } = useGLTF(path);
        const clonedScene = React.useMemo(() => scene.clone(), [scene]);
        return <primitive object={clonedScene} />;
    };

    // While checking or if missing, show fallback
    if (!weaponPath || fileExists === false || fileExists === null) {
        return (
            // @ts-ignore
            <group {...props} scale={scale}>
                 <mesh position={[0.2, -0.2, -0.5]} rotation={[0, Math.PI / 2, 0]}>
                    <boxGeometry args={[0.1, 0.1, 0.6]} />
                    <meshStandardMaterial color={fallbackColor} />
                </mesh>
            </group>
        );
    }

    return (
        // @ts-ignore
        <group {...props} scale={scale}>
            <Suspense fallback={
                <mesh position={[0.2, -0.2, -0.5]} rotation={[0, Math.PI / 2, 0]}>
                    <boxGeometry args={[0.05, 0.05, 0.4]} />
                    <meshStandardMaterial color={fallbackColor} wireframe />
                </mesh>
            }>
                <WithErrorBoundary fallback={
                     <mesh position={[0.2, -0.2, -0.5]} rotation={[0, Math.PI / 2, 0]}>
                        <boxGeometry args={[0.1, 0.1, 0.6]} />
                        <meshStandardMaterial color={fallbackColor} />
                    </mesh>
                }>
                     <GltfModel path={weaponPath} />
                </WithErrorBoundary>
            </Suspense>
        </group>
    );
}

// Simple Error Boundary for the model
class WithErrorBoundary extends React.Component<{ children: React.ReactNode, fallback: React.ReactNode }, { hasError: boolean }> {
    constructor(props: any) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(error: any) {
        return { hasError: true };
    }

    render() {
        if (this.state.hasError) {
            return this.props.fallback;
        }
        return this.props.children;
    }
}
