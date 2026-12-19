import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Grid, Html, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { REGION_MAP, formatLaterality } from '../data/anatomy';
import type {
  AnatomyLayer,
  BodySex,
  BodyView,
  Language,
  Laterality,
  PainMarker3D,
  RadiationPath,
} from '../types/clinical';

export type SurfaceStyle = 'muscle' | 'skin';
export type FocusZone = 'full' | 'head' | 'chest' | 'abdomen' | 'back' | 'legs';

export interface RaycastHitPayload {
  meshId: string;
  regionId: string;
  laterality: Laterality;
  point: [number, number, number];
  normal: [number, number, number];
}

export interface InspectedStructure {
  fmaId?: string;
  vi: string;
  en: string;
  regionId: string;
  laterality: Laterality;
  layer: AnatomyLayer;
}

interface Anatomy3DViewerProps {
  sex: BodySex;
  surfaceStyle: SurfaceStyle;
  lang: Language;
  activeLayers: Record<AnatomyLayer, boolean>;
  skinOpacity: number;
  showBilingualPins: boolean;
  markers: PainMarker3D[];
  radiationPaths: RadiationPath[];
  radiationMode: boolean;
  radiationStartRegion: string | null;
  cameraPreset: BodyView | 'reset';
  focusZone: FocusZone;
  presetNonce: number;
  focusNonce: number;
  zoomStep: number;
  autoRotate: boolean;
  /** Current NRS (0-10) or null when unknown; drives marker colour & pulse */
  painLevel?: number | null;
  onSelectHit: (hit: RaycastHitPayload) => void;
  onLoadStatusChange: (status: 'loading' | 'loaded' | 'error', errorMessage?: string) => void;
  onLayerStatusChange?: (layer: AnatomyLayer, status: 'idle' | 'loading' | 'loaded' | 'error') => void;
}

const CAMERA_TARGETS: Record<BodyView | 'reset', { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [0, 0.86, 2.78], target: [0, 0.83, 0] },
  back: { pos: [0, 0.86, -2.78], target: [0, 0.83, 0] },
  right: { pos: [-2.78, 0.86, 0], target: [0, 0.83, 0] }, // Patient's right (-X)
  left: { pos: [2.78, 0.86, 0], target: [0, 0.83, 0] },   // Patient's left (+X)
  reset: { pos: [0, 0.86, 2.78], target: [0, 0.83, 0] },
};

const FOCUS_ZONES: Record<FocusZone, { pos: [number, number, number]; target: [number, number, number] }> = {
  full: { pos: [0, 0.86, 2.78], target: [0, 0.83, 0] },
  head: { pos: [0, 1.48, 0.96], target: [0, 1.44, 0.04] },
  chest: { pos: [0, 1.24, 1.08], target: [0, 1.18, 0.04] },
  abdomen: { pos: [0, 1.00, 1.04], target: [0, 0.96, 0.05] },
  back: { pos: [0, 1.04, -1.24], target: [0, 1.00, -0.02] },
  legs: { pos: [0, 0.46, 1.45], target: [0, 0.42, 0.02] },
};

// Key bilingual anatomical pins split by Anterior vs Posterior view so front/back pins never overlap
const FRONT_PIN_REGIONS = [
  'head',
  'r_shoulder',
  'l_chest',
  'epigastrium',
  'r_upper_abd',
  'r_lower_abd',
  'l_lower_abd',
  'l_knee',
];
const BACK_PIN_REGIONS = ['head', 'upper_back', 'r_flank', 'l_flank', 'lower_back', 'r_hip'];

const DEFAULT_LOOK_TARGET = new THREE.Vector3(0, 0.83, 0);
const UP_Z = new THREE.Vector3(0, 0, 1);

interface HoverInfo {
  titleVi: string;
  titleEn: string;
  subVi?: string;
  subEn?: string;
  fmaId?: string;
  laterality: Laterality;
  point: [number, number, number];
}

interface PBRSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

/* ---------- Pain "heat" marker: glowing halo + expanding pulse rings, colour by NRS ---------- */

let glowTextureCache: THREE.Texture | null = null;
function getGlowTexture(): THREE.Texture {
  if (glowTextureCache) return glowTextureCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTextureCache = new THREE.CanvasTexture(canvas);
  glowTextureCache.colorSpace = THREE.SRGBColorSpace;
  return glowTextureCache;
}

export function painColor(level: number | null): string {
  if (level === null) return '#e11d48';
  if (level <= 3) return '#f59e0b';
  if (level <= 6) return '#f97316';
  return '#e11d48';
}

const PainMarker: React.FC<{
  position: [number, number, number];
  normal: [number, number, number];
  level: number | null;
  label: string;
}> = ({ position, normal, level, label }) => {
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Sprite>(null);
  const color = painColor(level);
  const intensity = level === null ? 0.6 : 0.35 + (level / 10) * 0.65;
  const quat = useMemo(() => {
    const n = new THREE.Vector3(...normal);
    if (n.lengthSq() < 0.01) n.set(0, 0, 1);
    return new THREE.Quaternion().setFromUnitVectors(UP_Z, n.normalize());
  }, [normal]);
  const tex = useMemo(() => getGlowTexture(), []);

  useFrame((state) => {
    // Faster, stronger pulse for higher pain scores (like a throbbing pain)
    const speed = 0.7 + intensity * 1.1;
    const t = state.clock.elapsedTime * speed;
    [ringA.current, ringB.current].forEach((ring, i) => {
      if (!ring) return;
      const p = (t + i * 0.5) % 1;
      const s = 0.6 + p * (1.6 + intensity * 1.4);
      ring.scale.setScalar(s);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.75;
    });
    if (halo.current) {
      const beat = 0.85 + Math.sin(t * Math.PI * 2) * 0.15;
      const hs = (0.07 + intensity * 0.07) * beat;
      halo.current.scale.set(hs, hs, hs);
    }
  });

  return (
    <group position={position}>
      <sprite ref={halo}>
        <spriteMaterial map={tex} color={color} transparent opacity={0.55 + intensity * 0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh>
        <sphereGeometry args={[0.012, 24, 24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} roughness={0.25} toneMapped={false} />
      </mesh>
      <group quaternion={quat} position={[normal[0] * 0.003, normal[1] * 0.003, normal[2] * 0.003]}>
        <mesh ref={ringA}>
          <ringGeometry args={[0.018, 0.022, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.7} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={ringB}>
          <ringGeometry args={[0.018, 0.022, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.7} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      <Html position={[0, 0.045, 0]} center style={{ pointerEvents: 'none' }}>
        <div className="marker-3d-tag" style={{ ['--pain' as string]: color }}>
          {label}
          {level !== null && <b className="marker-nrs">{level}/10</b>}
        </div>
      </Html>
    </group>
  );
};

/* Holographic turntable: soft disc, slowly rotating graduated ring, front indicator */
const Turntable: React.FC<{ dark: boolean }> = ({ dark }) => {
  const ring = useRef<THREE.Group>(null);
  useFrame((_, d) => {
    if (ring.current) ring.current.rotation.z += d * 0.12;
  });
  const ticks = useMemo(() => Array.from({ length: 72 }, (_, i) => i), []);
  const accent = dark ? '#4fe3d0' : '#0e8f8f';
  return (
    <group position={[0, 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh receiveShadow>
        <circleGeometry args={[0.5, 96]} />
        <meshStandardMaterial color={dark ? '#173847' : '#dfeef2'} roughness={0.55} metalness={0.15} transparent opacity={0.92} />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <ringGeometry args={[0.49, 0.505, 96]} />
        <meshBasicMaterial color={accent} transparent opacity={0.9} toneMapped={false} />
      </mesh>
      <group ref={ring} position={[0, 0, 0.002]}>
        {ticks.map((i) => {
          const a = (i / ticks.length) * Math.PI * 2;
          const long = i % 6 === 0;
          const r = 0.535;
          return (
            <mesh key={i} position={[Math.cos(a) * r, Math.sin(a) * r, 0]} rotation={[0, 0, a]}>
              <planeGeometry args={[long ? 0.028 : 0.014, 0.003]} />
              <meshBasicMaterial color={accent} transparent opacity={long ? 0.85 : 0.4} toneMapped={false} />
            </mesh>
          );
        })}
      </group>
      {/* Front (+Z, patient facing) indicator */}
      <mesh position={[0, -0.575, 0.002]}>
        <circleGeometry args={[0.02, 3]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
    </group>
  );
};

function getMeshRegionId(obj: THREE.Object3D): string | null {
  if (obj.userData && typeof obj.userData.regionId === 'string') {
    return obj.userData.regionId;
  }
  if (obj.name.startsWith('region__')) {
    return obj.name.slice('region__'.length);
  }
  return null;
}

interface SceneProps {
  sex: BodySex;
  surfaceStyle: SurfaceStyle;
  lang: Language;
  activeLayers: Record<AnatomyLayer, boolean>;
  skinOpacity: number;
  showBilingualPins: boolean;
  markers: PainMarker3D[];
  radiationPaths: RadiationPath[];
  cameraPreset: BodyView | 'reset';
  focusZone: FocusZone;
  presetNonce: number;
  focusNonce: number;
  zoomStep: number;
  autoRotate: boolean;
  painLevel: number | null;
  dark: boolean;
  onSelectHit: (hit: RaycastHitPayload) => void;
  onInspectStructure: (item: InspectedStructure | null) => void;
  onHoverChange: (info: HoverInfo | null) => void;
  onAzimuthChange: (azimuthRad: number) => void;
  onDraggingChange: (dragging: boolean) => void;
  onLoadStatusChange: (status: 'loading' | 'loaded' | 'error', errorMessage?: string) => void;
  onLayerStatusChange?: (layer: AnatomyLayer, status: 'idle' | 'loading' | 'loaded' | 'error') => void;
}

const AnatomyScene: React.FC<SceneProps> = ({
  sex,
  surfaceStyle,
  lang: _lang,
  activeLayers,
  skinOpacity,
  showBilingualPins,
  markers,
  radiationPaths,
  cameraPreset,
  focusZone,
  presetNonce,
  focusNonce,
  zoomStep,
  autoRotate,
  painLevel,
  dark,
  onSelectHit,
  onInspectStructure,
  onHoverChange,
  onAzimuthChange,
  onDraggingChange,
  onLoadStatusChange,
  onLayerStatusChange,
}) => {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const reticleRef = useRef<THREE.Group | null>(null);

  const [surfaceScene, setSurfaceScene] = useState<THREE.Group | null>(null);
  const [layerScenes, setLayerScenes] = useState<Partial<Record<AnatomyLayer, THREE.Group>>>({});
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [hoveredInternalName, setHoveredInternalName] = useState<string | null>(null);
  const [pbrTextures, setPbrTextures] = useState<Record<string, PBRSet>>({});
  const [isBackSide, setIsBackSide] = useState<boolean>(false);

  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const animatingCamPos = useRef<THREE.Vector3 | null>(null);
  const animatingTarget = useRef<THREE.Vector3 | null>(null);
  const prevZoomStep = useRef<number>(zoomStep);
  const lastAzimuth = useRef<number>(0);
  const isDraggingRef = useRef(false);
  const introPlayed = useRef(false);

  const selectedRegionIds = useMemo(
    () => new Set(markers.map((m) => m.regionId)),
    [markers]
  );

  // Load HD PBR texture sets (Skin Male, Skin Female, Sculpted Muscle Atlas)
  useEffect(() => {
    const texLoader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy?.() || 4);

    const loadTex = (url: string, isColor: boolean) => {
      const t = texLoader.load(url);
      t.flipY = false;
      t.anisotropy = maxAniso;
      if (isColor) {
        t.colorSpace = THREE.SRGBColorSpace;
      }
      t.needsUpdate = true;
      return t;
    };

    const skinNormal = loadTex('/textures/skin_normal.png', false);
    const skinRough = loadTex('/textures/skin_roughness.jpg', false);

    const sets: Record<string, PBRSet> = {
      skin_male: {
        map: loadTex('/textures/skin_male_albedo.jpg', true),
        normalMap: skinNormal,
        roughnessMap: skinRough,
      },
      skin_female: {
        map: loadTex('/textures/skin_female_albedo.jpg', true),
        normalMap: skinNormal,
        roughnessMap: skinRough,
      },
      muscle: {
        map: loadTex('/textures/muscle_albedo.jpg', true),
        normalMap: loadTex('/textures/muscle_normal.png', false),
        roughnessMap: loadTex('/textures/muscle_roughness.jpg', false),
      },
    };
    setPbrTextures(sets);

    return () => {
      Object.values(sets).forEach((s) => {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
      });
    };
  }, [gl]);

  // Load real MakeHuman / MPFB2 UV-mapped surface GLB (male.glb / female.glb)
  useEffect(() => {
    let cancelled = false;
    onLoadStatusChange('loading');
    const loader = new GLTFLoader();
    const url = sex === 'male' ? '/models/male.glb' : '/models/female.glb';

    loader.load(
      url,
      (gltf) => {
        if (cancelled) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.material = new THREE.MeshPhysicalMaterial({
              color: '#ffffff',
              roughness: 1.0,
              metalness: 0.0,
              clearcoat: 0.08,
              clearcoatRoughness: 0.55,
              // Skin: soft peach sheen + low specular approximates sub-surface scattering
              sheen: 0.45,
              sheenRoughness: 0.62,
              sheenColor: new THREE.Color('#ffcdb8'),
              ior: 1.4,
              specularIntensity: 0.42,
              specularColor: new THREE.Color('#fff1ea'),
              envMapIntensity: 0.95,
            });
          }
        });
        setSurfaceScene(root);
        onLoadStatusChange('loaded');
        // Cinematic fly-in the first time the body appears
        if (!introPlayed.current) {
          introPlayed.current = true;
          camera.position.set(1.9, 1.75, 4.4);
          animatingCamPos.current = new THREE.Vector3(...CAMERA_TARGETS.front.pos);
          animatingTarget.current = new THREE.Vector3(...CAMERA_TARGETS.front.target);
        }
      },
      undefined,
      (err) => {
        if (cancelled) return;
        setSurfaceScene(null);
        onLoadStatusChange('error', err instanceof Error ? err.message : 'Failed to load 3D GLB mesh');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [sex, onLoadStatusChange, camera]);

  // Load complete bilateral BodyParts3D internal anatomical layers on demand
  useEffect(() => {
    const internalLayers: AnatomyLayer[] = ['muscles', 'skeleton', 'organs'];
    const loader = new GLTFLoader();

    internalLayers.forEach((layer) => {
      if (!activeLayers[layer] || layerScenes[layer]) return;
      onLayerStatusChange?.(layer, 'loading');
      loader.load(
        `/models/${layer}.glb`,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.material = new THREE.MeshPhysicalMaterial({
                vertexColors: true,
                roughness: layer === 'skeleton' ? 0.56 : 0.34,
                metalness: 0.04,
                clearcoat: layer === 'organs' ? 0.38 : 0.10,
                clearcoatRoughness: 0.32,
                side: THREE.DoubleSide,
              });
            }
          });
          setLayerScenes((prev) => ({ ...prev, [layer]: root }));
          onLayerStatusChange?.(layer, 'loaded');
        },
        undefined,
        () => {
          onLayerStatusChange?.(layer, 'error');
        }
      );
    });
  }, [activeLayers, layerScenes, onLayerStatusChange]);

  const internalScale = useMemo<[number, number, number]>(
    () => (sex === 'female' ? [0.91, 0.92, 0.91] : [1, 1, 1]),
    [sex]
  );

  const anyInternalVisible = activeLayers.muscles || activeLayers.skeleton || activeLayers.organs;
  const effectiveSkinOpacity = anyInternalVisible ? Math.min(skinOpacity, 0.28) : skinOpacity;

  // Apply PBR textures & hover/selection emissive highlights to surface
  useEffect(() => {
    if (!surfaceScene) return;
    const activeSet =
      surfaceStyle === 'muscle'
        ? pbrTextures.muscle
        : sex === 'female'
          ? pbrTextures.skin_female
          : pbrTextures.skin_male;

    surfaceScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      const rid = getMeshRegionId(mesh);
      const isSelected = rid ? selectedRegionIds.has(rid) : false;
      const isHovered = rid ? hoveredRegionId === rid : false;

      if (activeSet) {
        mat.map = activeSet.map;
        mat.normalMap = activeSet.normalMap;
        mat.roughnessMap = activeSet.roughnessMap;
        mat.normalScale.set(
          surfaceStyle === 'muscle' ? 1.08 : 0.65,
          surfaceStyle === 'muscle' ? 1.08 : 0.65
        );
        mat.clearcoat = surfaceStyle === 'muscle' ? 0.13 : 0.08;
        mat.clearcoatRoughness = surfaceStyle === 'muscle' ? 0.40 : 0.58;
        mat.sheenColor.set(surfaceStyle === 'muscle' ? '#ff9d8a' : '#ffd8c4');
      }

      if (isSelected) {
        mat.emissive.set('#e11d48');
        mat.emissiveIntensity = 0.54;
      } else if (isHovered) {
        mat.emissive.set('#0891b2');
        mat.emissiveIntensity = 0.24;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }

      const translucent = effectiveSkinOpacity < 0.99;
      mat.transparent = translucent;
      mat.opacity = isSelected ? Math.max(effectiveSkinOpacity, 0.76) : effectiveSkinOpacity;
      mat.depthWrite = !translucent || isSelected;
      mat.needsUpdate = true;
    });
  }, [surfaceScene, pbrTextures, surfaceStyle, sex, selectedRegionIds, hoveredRegionId, effectiveSkinOpacity]);

  // Highlight hovered internal organ/bone/muscle in teal glow
  useEffect(() => {
    (['muscles', 'skeleton', 'organs'] as AnatomyLayer[]).forEach((layer) => {
      const grp = layerScenes[layer];
      if (!grp) return;
      grp.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        if (hoveredInternalName && mesh.name === hoveredInternalName) {
          mat.emissive.set('#0ea5e9');
          mat.emissiveIntensity = 0.45;
        } else {
          mat.emissive.set('#000000');
          mat.emissiveIntensity = 0;
        }
      });
    });
  }, [layerScenes, hoveredInternalName]);

  // Camera orientation preset trigger
  useEffect(() => {
    if (presetNonce === 0) return;
    const cfg = CAMERA_TARGETS[cameraPreset] ?? CAMERA_TARGETS.front;
    animatingCamPos.current = new THREE.Vector3(...cfg.pos);
    animatingTarget.current = new THREE.Vector3(...cfg.target);
  }, [cameraPreset, presetNonce]);

  // 1-Tap Anatomical Focus Zone preset trigger (Head, Chest, Abdomen, Back, Legs, Full)
  useEffect(() => {
    if (focusNonce === 0) return;
    const cfg = FOCUS_ZONES[focusZone] ?? FOCUS_ZONES.full;
    animatingCamPos.current = new THREE.Vector3(...cfg.pos);
    animatingTarget.current = new THREE.Vector3(...cfg.target);
  }, [focusZone, focusNonce]);

  // Explicit zoom in / zoom out button support
  useEffect(() => {
    if (zoomStep === prevZoomStep.current) return;
    const delta = zoomStep - prevZoomStep.current;
    prevZoomStep.current = zoomStep;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const dir = camera.position.clone().sub(ctrl.target);
    const factor = delta > 0 ? 0.80 : 1.24;
    const nextLen = THREE.MathUtils.clamp(dir.length() * factor, 0.58, 4.2);
    dir.setLength(nextLen);
    camera.position.copy(ctrl.target).add(dir);
    ctrl.update();
  }, [zoomStep, camera]);

  // Smooth spherical camera orbit preset animation (orbits cleanly AROUND the body)
  useFrame((state, delta) => {
    const ctrl = controlsRef.current;
    const step = 1 - Math.exp(-Math.min(delta, 0.1) * 9.5);
    if (animatingCamPos.current && ctrl) {
      const tgt = animatingTarget.current ?? DEFAULT_LOOK_TARGET;
      ctrl.target.lerp(tgt, step);

      const curOffset = camera.position.clone().sub(ctrl.target);
      const dstOffset = animatingCamPos.current.clone().sub(tgt);
      const curSph = new THREE.Spherical().setFromVector3(curOffset);
      const dstSph = new THREE.Spherical().setFromVector3(dstOffset);

      let dTheta = dstSph.theta - curSph.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      if (Math.abs(Math.abs(dTheta) - Math.PI) < 0.02) dTheta = Math.PI;

      curSph.theta += dTheta * step;
      curSph.phi += (dstSph.phi - curSph.phi) * step;
      curSph.radius += (dstSph.radius - curSph.radius) * step;

      camera.position.copy(ctrl.target).add(new THREE.Vector3().setFromSpherical(curSph));
      ctrl.update();

      if (
        Math.abs(dTheta) < 0.012 &&
        Math.abs(dstSph.phi - curSph.phi) < 0.012 &&
        Math.abs(dstSph.radius - curSph.radius) < 0.015 &&
        ctrl.target.distanceTo(tgt) < 0.01
      ) {
        camera.position.copy(animatingCamPos.current);
        ctrl.target.copy(tgt);
        ctrl.update();
        animatingCamPos.current = null;
        animatingTarget.current = null;
      }
    }

    if (ctrl) {
      ctrl.target.x = THREE.MathUtils.clamp(ctrl.target.x, -0.35, 0.35);
      ctrl.target.y = THREE.MathUtils.clamp(ctrl.target.y, 0.16, 1.56);
      ctrl.target.z = THREE.MathUtils.clamp(ctrl.target.z, -0.35, 0.35);
    }

    // Subtle physiological breathing micro-motion
    if (modelGroupRef.current && !isDraggingRef.current) {
      const breath = Math.sin(state.clock.elapsedTime * 1.45) * 0.5 + 0.5;
      modelGroupRef.current.scale.set(
        1 + breath * 0.0032,
        1 + breath * 0.0014,
        1 + breath * 0.0062
      );
    }

    const az = Math.atan2(
      camera.position.x - (ctrl?.target.x ?? 0),
      camera.position.z - (ctrl?.target.z ?? 0)
    );
    if (Math.abs(az - lastAzimuth.current) > 0.05) {
      lastAzimuth.current = az;
      onAzimuthChange(az);
      const deg = ((az * 180) / Math.PI + 360) % 360;
      const nowBack = deg >= 115 && deg <= 245;
      setIsBackSide((prev) => (prev === nowBack ? prev : nowBack));
    }
  });

  // Compute centroid map for 3D pins and radiation arcs
  const regionCentroids = useMemo(() => {
    const map: Record<string, [number, number, number]> = {};
    if (!surfaceScene) return map;
    surfaceScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const rid = getMeshRegionId(obj);
      if (!rid) return;
      const mesh = obj as THREE.Mesh;
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      if (box) {
        const c = new THREE.Vector3();
        box.getCenter(c);
        map[rid] = [c.x, c.y, c.z];
      }
    });
    return map;
  }, [surfaceScene]);

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  }, []);

  const isDragGesture = (e: ThreeEvent<MouseEvent>) => {
    if (!pointerDownPos.current) return false;
    return Math.hypot(e.clientX - pointerDownPos.current.x, e.clientY - pointerDownPos.current.y) > 6;
  };

  const handleSurfaceClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (isDragGesture(e)) return;
      const mesh = e.object as THREE.Mesh;
      const rid = getMeshRegionId(mesh);
      if (!rid) return;

      const localPt = modelGroupRef.current
        ? modelGroupRef.current.worldToLocal(e.point.clone())
        : e.point.clone();
      const n = e.face?.normal ? e.face.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);
      const region = REGION_MAP[rid];
      const lat: Laterality =
        region?.laterality ?? (rid.startsWith('r_') ? 'right' : rid.startsWith('l_') ? 'left' : 'midline');

      onSelectHit({
        meshId: mesh.name || `region__${rid}`,
        regionId: rid,
        laterality: lat,
        point: [
          Number(localPt.x.toFixed(4)),
          Number(localPt.y.toFixed(4)),
          Number(localPt.z.toFixed(4)),
        ],
        normal: [Number(n.x.toFixed(3)), Number(n.y.toFixed(3)), Number(n.z.toFixed(3))],
      });
    },
    [onSelectHit]
  );

  const handleInternalClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (isDragGesture(e)) return;
      const mesh = e.object as THREE.Mesh;
      const ud = mesh.userData as {
        fmaId?: string;
        vi?: string;
        en?: string;
        regionId?: string;
        laterality?: Laterality;
        layer?: AnatomyLayer;
      };
      if (ud?.vi && ud?.en && ud?.regionId) {
        onInspectStructure({
          fmaId: ud.fmaId,
          vi: ud.vi,
          en: ud.en,
          regionId: ud.regionId,
          laterality: ud.laterality ?? 'midline',
          layer: ud.layer ?? 'organs',
        });
      }
      handleSurfaceClick(e);
    },
    [handleSurfaceClick, onInspectStructure]
  );

  const handleDoubleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const targetPt = e.point.clone();
      const viewDir = camera.position.clone().sub(targetPt).normalize();
      animatingTarget.current = targetPt;
      animatingCamPos.current = targetPt.clone().add(viewDir.multiplyScalar(1.02));
    },
    [camera]
  );

  const updateReticle = useCallback((pt: THREE.Vector3, worldNormal: THREE.Vector3) => {
    if (!reticleRef.current) return;
    reticleRef.current.visible = true;
    reticleRef.current.position.copy(pt).addScaledVector(worldNormal, 0.005);
    reticleRef.current.quaternion.setFromUnitVectors(UP_Z, worldNormal.clone().normalize());
  }, []);

  const handleSurfaceHover = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (isDraggingRef.current) return;
      const mesh = e.object as THREE.Mesh;
      const rid = getMeshRegionId(mesh);
      if (!rid) return;
      setHoveredRegionId(rid);
      setHoveredInternalName(null);
      const wn = e.face?.normal
        ? e.face.normal.clone().transformDirection(mesh.matrixWorld).normalize()
        : new THREE.Vector3(0, 0, 1);
      updateReticle(e.point, wn);
      const region = REGION_MAP[rid];
      if (region) {
        onHoverChange({
          titleVi: region.vi,
          titleEn: region.en,
          laterality: region.laterality,
          point: [e.point.x, e.point.y, e.point.z],
        });
      }
    },
    [onHoverChange, updateReticle]
  );

  const handleInternalHover = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (isDraggingRef.current) return;
      const mesh = e.object as THREE.Mesh;
      setHoveredInternalName(mesh.name || null);
      const ud = mesh.userData as {
        fmaId?: string;
        vi?: string;
        en?: string;
        regionId?: string;
        laterality?: Laterality;
      };
      if (ud?.vi && ud?.en) {
        const reg = ud.regionId ? REGION_MAP[ud.regionId] : undefined;
        onHoverChange({
          titleVi: ud.vi,
          titleEn: ud.en,
          subVi: reg ? `Vùng chiếu: ${reg.vi}` : undefined,
          subEn: reg ? `Surface: ${reg.en}` : undefined,
          fmaId: ud.fmaId,
          laterality: ud.laterality ?? 'midline',
          point: [e.point.x, e.point.y, e.point.z],
        });
      }
    },
    [onHoverChange]
  );

  const handlePointerOut = useCallback(() => {
    setHoveredRegionId(null);
    setHoveredInternalName(null);
    onHoverChange(null);
    if (reticleRef.current) reticleRef.current.visible = false;
  }, [onHoverChange]);

  return (
    <>


      {/* Medical Photography Softbox HDR Environment */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.3} position={[0, 5, 2]} scale={[6, 4, 1]} rotation={[Math.PI / 2.6, 0, 0]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.7} position={[-4, 2, 3]} scale={[3, 6, 1]} rotation={[0, Math.PI / 3, 0]} color="#fff3eb" />
        <Lightformer form="rect" intensity={1.5} position={[4, 2.2, 2.5]} scale={[3, 6, 1]} rotation={[0, -Math.PI / 3, 0]} color="#e6f4ff" />
        <Lightformer form="ring" intensity={2.1} position={[0, 2.4, -3.5]} scale={4} color="#e8f7ff" />
      </Environment>

      {/* Three-point medical studio lights */}
      <ambientLight intensity={0.22} />
      <hemisphereLight args={['#ffffff', '#cddde6', 0.48]} />
      <directionalLight position={[3.5, 3.4, 2.4]} intensity={1.85} color="#fff9f3" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={6} />
      {/* Cool rim light: separates the silhouette from the background like studio photography */}
      <spotLight position={[0, 2.2, -2.6]} angle={0.6} penumbra={0.8} intensity={dark ? 14 : 8} color="#9fe9ff" distance={7} />
      <directionalLight position={[-2.6, 2.0, 1.8]} intensity={0.56} color="#e6f2ff" />
      <directionalLight position={[-1.7, 2.4, -3.2]} intensity={1.65} color="#c0f6ff" />

      {/* Grounded Studio Contact Shadow (baked once for 60fps orbit) */}
      <ContactShadows key={surfaceScene?.uuid} frames={1} position={[0, 0.002, 0]} opacity={dark ? 0.55 : 0.4} scale={2.4} blur={2.4} far={1.8} color={dark ? '#02141c' : '#243b53'} />

      {/* Fading floor grid gives depth & scale */}
      <Grid
        position={[0, -0.001, 0]}
        args={[10, 10]}
        cellSize={0.1}
        cellThickness={0.5}
        sectionSize={0.5}
        sectionThickness={1}
        cellColor={dark ? '#1d4a5a' : '#c3d9e1'}
        sectionColor={dark ? '#2c7383' : '#9cc3cf'}
        fadeDistance={5.5}
        fadeStrength={1.6}
        infiniteGrid
        followCamera={false}
      />

      <Turntable dark={dark} />

      {/* Live 3D Surface-Aligned Hover Reticle */}
      <group ref={reticleRef} visible={false}>
        <mesh>
          <ringGeometry args={[0.014, 0.021, 32]} />
          <meshBasicMaterial color="#0891b2" side={THREE.DoubleSide} transparent opacity={0.92} />
        </mesh>
        <mesh>
          <circleGeometry args={[0.0035, 16]} />
          <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
        </mesh>
      </group>

      <group ref={modelGroupRef} name="MediBridgePatientRoot">
        {surfaceScene && activeLayers.skin && (
          <primitive
            object={surfaceScene}
            onPointerDown={handlePointerDown}
            onClick={handleSurfaceClick}
            onDoubleClick={handleDoubleClick}
            onPointerMove={handleSurfaceHover}
            onPointerOut={handlePointerOut}
          />
        )}

        {(['muscles', 'skeleton', 'organs'] as AnatomyLayer[]).map((layer) =>
          activeLayers[layer] && layerScenes[layer] ? (
            <primitive
              key={layer}
              object={layerScenes[layer]!}
              scale={internalScale}
              onPointerDown={handlePointerDown}
              onClick={handleInternalClick}
              onDoubleClick={handleDoubleClick}
              onPointerMove={handleInternalHover}
              onPointerOut={handlePointerOut}
            />
          ) : null
        )}

        {/* Optional Toggleable Bilingual 3D Anatomical Landmarks (auto-filtered by Front vs Back camera angle) */}
        {showBilingualPins &&
          (isBackSide ? BACK_PIN_REGIONS : FRONT_PIN_REGIONS).map((rid) => {
            const pt = regionCentroids[rid];
            const reg = REGION_MAP[rid];
            if (!pt || !reg || selectedRegionIds.has(rid)) return null;
            const zPush = isBackSide ? -0.06 : 0.065;
            return (
              <Html
                key={`pin_${rid}`}
                position={[pt[0], pt[1], pt[2] + zPush]}
                center
                zIndexRange={[10, 0]}
              >
                <button
                  type="button"
                  className="bilingual-3d-pin"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelectHit({
                      meshId: `region__${rid}`,
                      regionId: rid,
                      laterality: reg.laterality,
                      point: pt,
                      normal: [0, 0, zPush > 0 ? 1 : -1],
                    });
                  }}
                >
                  <strong>{reg[_lang]}</strong>
                </button>
              </Html>
            );
          })}

        {/* Local 3D Pain Markers: pulsing heat halo coloured by NRS */}
        {markers.map((marker) => {
          const fallbackPt = regionCentroids[marker.regionId] ?? [0, 1.0, 0.15];
          const pt = marker.source === '3d_raycast' ? marker.point : fallbackPt;
          const region = REGION_MAP[marker.regionId];
          const nrm: [number, number, number] =
            marker.source === '3d_raycast' && marker.normal ? marker.normal : [0, 0, pt[2] >= 0 ? 1 : -1];
          return (
            <PainMarker
              key={marker.id}
              position={pt}
              normal={nrm}
              level={painLevel}
              label={region ? region[_lang] : marker.regionId}
            />
          );
        })}
        {/* Patient-indicated 3D Pain Radiation Arcs */}
        {radiationPaths.map((rad) => {
          const pA =
            rad.fromPoint ??
            markers.find((m) => m.regionId === rad.fromRegionId)?.point ??
            regionCentroids[rad.fromRegionId];
          const pB =
            rad.toPoint ??
            markers.find((m) => m.regionId === rad.toRegionId)?.point ??
            regionCentroids[rad.toRegionId];
          if (!pA || !pB) return null;
          const vA = new THREE.Vector3(...pA);
          const vB = new THREE.Vector3(...pB);
          const mid = vA.clone().add(vB).multiplyScalar(0.5);
          const radial = new THREE.Vector3(mid.x, 0, mid.z);
          if (radial.lengthSq() < 0.001) radial.set(0, 0, 1);
          radial.normalize().multiplyScalar(0.085);
          mid.add(radial);
          const curve = new THREE.QuadraticBezierCurve3(vA, mid, vB);
          const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.0065, 8, false);
          return (
            <mesh key={rad.id} geometry={tubeGeo}>
              <meshStandardMaterial color="#ea580c" emissive="#fb923c" emissiveIntensity={0.75} />
            </mesh>
          );
        })}
      </group>

      <OrbitControls
        ref={controlsRef}
        target={[DEFAULT_LOOK_TARGET.x, DEFAULT_LOOK_TARGET.y, DEFAULT_LOOK_TARGET.z]}
        enablePan
        screenSpacePanning
        panSpeed={0.75}
        rotateSpeed={0.88}
        zoomSpeed={0.95}
        enableDamping
        dampingFactor={0.055}
        minDistance={0.58}
        maxDistance={4.2}
        minPolarAngle={0.14}
        maxPolarAngle={Math.PI - 0.14}
        autoRotate={autoRotate}
        autoRotateSpeed={1.5}
        onStart={() => {
          animatingCamPos.current = null;
          animatingTarget.current = null;
          isDraggingRef.current = true;
          onDraggingChange(true);
        }}
        onEnd={() => {
          isDraggingRef.current = false;
          onDraggingChange(false);
        }}
      />
    </>
  );
};

export const Anatomy3DViewer: React.FC<Anatomy3DViewerProps> = ({
  sex,
  surfaceStyle,
  lang,
  activeLayers,
  skinOpacity,
  showBilingualPins,
  markers,
  radiationPaths,
  radiationMode,
  radiationStartRegion,
  cameraPreset,
  focusZone,
  presetNonce,
  focusNonce,
  zoomStep,
  autoRotate,
  painLevel = null,
  onSelectHit,
  onLoadStatusChange,
  onLayerStatusChange,
}) => {
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [inspected, setInspected] = useState<InspectedStructure | null>(null);
  const [azimuth, setAzimuth] = useState<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const [studio,setStudio] = useState(true);
  const [expanded,setExpanded] = useState(false);
  useEffect(() => {
    const sync = () => setExpanded(document.fullscreenElement === shell.current);
    document.addEventListener('fullscreenchange',sync);
    return () => document.removeEventListener('fullscreenchange',sync);
  },[]);
  const [webglLost, setWebglLost] = useState(false);

  const handleCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.07;
      const dom = gl.domElement;
      const onLost = (ev: Event) => {
        ev.preventDefault();
        setWebglLost(true);
        onLoadStatusChange('error', 'WebGL context lost');
      };
      dom.addEventListener('webglcontextlost', onLost, false);
    },
    [onLoadStatusChange]
  );

  const viewOrientation = useMemo(() => {
    const deg = ((azimuth * 180) / Math.PI + 360) % 360;
    if (deg >= 315 || deg < 45) {
      return { left: 'P / R', right: 'T / L', viewVi: 'Mặt trước (360°)', viewEn: 'Anterior (360°)' };
    }
    if (deg >= 45 && deg < 135) {
      return { left: 'Trước / Ant', right: 'Sau / Post', viewVi: 'Mặt bên trái BN', viewEn: "Patient's Left Side" };
    }
    if (deg >= 135 && deg < 225) {
      return { left: 'T / L', right: 'P / R', viewVi: 'Mặt sau (360°)', viewEn: 'Posterior (360°)' };
    }
    return { left: 'Sau / Post', right: 'Trước / Ant', viewVi: 'Mặt bên phải BN', viewEn: "Patient's Right Side" };
  }, [azimuth]);

  if (webglLost) {
    return (
      <div className="webgl-error" role="alert">
        <strong>3D model not loaded</strong> — WebGL context lost. Switching to 2D fallback.
      </div>
    );
  }

  return (
    <div
      className={`canvas-3d-shell ${isDragging ? 'grabbing' : 'grab'}`}
      data-testid="anatomy-3d-viewer" ref={shell} data-studio={studio}
    >
      <div className="orientation-hud">
        <span className="hud-pill" data-testid="hud-left">{viewOrientation.left}</span>
        <span className="hud-view-label">
          {lang === 'vi' ? viewOrientation.viewVi : viewOrientation.viewEn}
        </span>
        <span className="hud-pill" data-testid="hud-right">{viewOrientation.right}</span>
      </div>

      {radiationMode && (
        <div className="radiation-hud" role="status">
          {radiationStartRegion
            ? lang === 'vi'
              ? `Đang vẽ hướng lan từ "${REGION_MAP[radiationStartRegion]?.vi}" → chạm vùng đích`
              : `Drawing pain spread from "${REGION_MAP[radiationStartRegion]?.en}" → tap target region`
            : lang === 'vi'
              ? 'Chế độ vẽ hướng lan đau: chạm vùng bắt đầu rồi chạm vùng lan tới'
              : 'Pain spread mode: tap starting region, then tap destination region'}
        </div>
      )}

      {/* Deep Organ / Bone / Muscle Bilingual Clinical Inspector */}
      {inspected && (
        <div className="organ-inspector-hud" data-testid="organ-inspector">
          <div>
            <span className="inspector-tag">
              {inspected.layer.toUpperCase()} {inspected.fmaId ? `· ${inspected.fmaId}` : ''}
            </span>
            <strong>
              {inspected[lang]}
            </strong>
            <small>
              {lang === 'vi' ? 'Vùng chiếu bề mặt: ' : 'Surface projection: '}
              {REGION_MAP[inspected.regionId]?.[lang]}
            </small>
          </div>
          <button
            type="button"
            className="inspector-close"
            aria-label="Close anatomy inspector"
            onClick={() => setInspected(null)}
          >
            ×
          </button>
        </div>
      )}

      {hoverInfo && !isDragging && (
        <div className="hover-hud" aria-live="polite">
          <strong>{lang === 'vi' ? hoverInfo.titleVi : hoverInfo.titleEn}</strong>
          
          {(hoverInfo.subVi || hoverInfo.subEn) && (
            <span className="hover-sub">{lang === 'vi' ? hoverInfo.subVi : hoverInfo.subEn}</span>
          )}
          <small>
            {formatLaterality(hoverInfo.laterality, lang)}
            {hoverInfo.fmaId ? ` · ${hoverInfo.fmaId}` : ''}
          </small>
        </div>
      )}

      <div className="atlas-stage">
      <Canvas
        shadows="soft"
        dpr={[1, 2]}
        camera={{ position: [0, 0.86, 2.78], fov: 38, near: 0.08, far: 25 }}
        onCreated={handleCreated}
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
      >
        <AnatomyScene
          sex={sex}
          surfaceStyle={surfaceStyle}
          lang={lang}
          activeLayers={activeLayers}
          skinOpacity={skinOpacity}
          showBilingualPins={showBilingualPins}
          markers={markers}
          radiationPaths={radiationPaths}
          cameraPreset={cameraPreset}
          focusZone={focusZone}
          presetNonce={presetNonce}
          focusNonce={focusNonce}
          zoomStep={zoomStep}
          autoRotate={autoRotate}
          painLevel={painLevel}
          dark={studio}
          onSelectHit={onSelectHit}
          onInspectStructure={setInspected}
          onHoverChange={setHoverInfo}
          onAzimuthChange={setAzimuth}
          onDraggingChange={setIsDragging}
          onLoadStatusChange={onLoadStatusChange}
          onLayerStatusChange={onLayerStatusChange}
        />
      </Canvas>
      </div>

      <div className="atlas-tools">
        <span>{lang === 'vi' ? 'Kéo xoay · Nhấp đúp soi cận' : 'Drag to orbit · Double-click to zoom'}</span>
        <button type="button" onClick={()=>setStudio(!studio)}>
          {studio ? (lang==='vi'?'☀ Nền sáng':'☀ Light') : (lang==='vi'?'◐ Nền tối':'◐ Dark')}
        </button>
        {document.fullscreenEnabled && <button type="button" onClick={() => {
          if(expanded) void document.exitFullscreen();
          else void shell.current?.requestFullscreen();
        }}>{expanded ? (lang==='vi'?'Thu nhỏ':'Exit') : (lang==='vi'?'⛶ Toàn màn hình':'⛶ Full screen')}</button>}
      </div>
    </div>
  );
};
