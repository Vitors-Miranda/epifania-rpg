import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Eraser, Flame } from 'lucide-react';

export type DieSides = 4 | 6 | 8 | 10 | 12 | 20;
export type DieTone = 'ivory' | 'risk' | 'success' | 'bane';

export interface TrayDieResult {
  id: string;
  sides: DieSides;
  value: number;
  locked: boolean;
}

export interface DiceTrayInitialDie {
  sides: DieSides;
  value: number;
  locked?: boolean;
}

export interface DiceTray3DHandle {
  /** Limpa a bandeja e joga uma parada inteira (ex.: 5d6). */
  throwPool: (sides: DieSides, count: number, risk?: boolean) => void;
  /** Forçar Rolagem: mantém 6 e 1 travados e re-joga apenas 2, 3, 4 e 5. */
  pushMisses: () => void;
  /** Remove todos os dados da bandeja. */
  clear: () => void;
  getDice: () => TrayDieResult[];
}

interface DiceTray3DProps {
  onSettle: (dice: TrayDieResult[]) => void;
  onRollingChange: (rolling: boolean) => void;
  onClear?: () => void;
  initialDice?: DiceTrayInitialDie[];
  className?: string;
}

/* -------------------------------------------------------------------------- */
/*  Constantes da mesa                                                        */
/* -------------------------------------------------------------------------- */

const SIDES_LIST: DieSides[] = [6, 4, 8, 10, 12, 20];
const DND_MIME = 'application/x-argus-die';

const TRAY_RADIUS = 5;
const TRAY_APOTHEM = TRAY_RADIUS * Math.cos(Math.PI / 6);
const WALL_LENGTH = TRAY_RADIUS + 0.9;
const WALL_HEIGHT = 1.15;
const WALL_THICKNESS = 0.42;
const WALL_TILT = THREE.MathUtils.degToRad(11);
const DIE_RADIUS = 0.85; // raio circunscrito (todos os dados têm o mesmo porte)
const D6_HALF = DIE_RADIUS / Math.sqrt(3);
const TRAY_BACKGROUND_HEIGHT = 300;

const PHI = (1 + Math.sqrt(5)) / 2;

const CALM_LINEAR = 0.16;
const CALM_ANGULAR = 0.22;
const CALM_TIME = 0.22;
const MAX_DIE_AGE = 7;
const GRAVITY = -24;

/* -------------------------------------------------------------------------- */
/*  Geometria dos dados (blueprints compartilhados)                           */
/* -------------------------------------------------------------------------- */

interface DieFaceDef {
  indices: number[];
  normal: THREE.Vector3;
}

interface DieBlueprint {
  sides: DieSides;
  vertices: THREE.Vector3[];
  faces: DieFaceDef[];
  faceValues: number[];
  geometry: THREE.BufferGeometry;
  textures: THREE.CanvasTexture[];
}

const blueprintCache = new Map<DieSides, DieBlueprint>();
const convexShapeCache = new Map<DieSides, CANNON.ConvexPolyhedron>();

function v3(x: number, y: number, z: number) {
  return new THREE.Vector3(x, y, z);
}

/**
 * Enumera as faces de um poliedro convexo por planos de apoio: um trio de
 * vértices define uma face quando todos os demais ficam do mesmo lado do
 * plano. Os vértices coplanares viram o polígono da face, em ordem CCW
 * vista de fora. Funciona para triângulos, quadriláteros e pentágonos.
 */
function facesFromVertices(vertices: THREE.Vector3[]): number[][] {
  const n = vertices.length;
  const solidCenter = new THREE.Vector3();
  vertices.forEach((v) => solidCenter.add(v));
  solidCenter.divideScalar(n);

  const faces: number[][] = [];
  const faceNormals: THREE.Vector3[] = [];
  const eps = 1e-4;
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        ab.subVectors(vertices[j], vertices[i]);
        ac.subVectors(vertices[k], vertices[i]);
        normal.crossVectors(ab, ac);
        if (normal.lengthSq() < 1e-10) continue;
        normal.normalize();
        let planeD = normal.dot(vertices[i]);

        let above = 0;
        let below = 0;
        for (let m = 0; m < n; m++) {
          const d = normal.dot(vertices[m]) - planeD;
          if (d > eps) above++;
          else if (d < -eps) below++;
        }
        if (above > 0 && below > 0) continue;

        // Normal sempre para fora (inverte o plano junto)
        if (normal.dot(solidCenter) > planeD) {
          normal.negate();
          planeD = -planeD;
        }

        // Mesmo plano de apoio já registrado (tolerante a ruído numérico)
        if (faceNormals.some((existing) => existing.dot(normal) > 0.99999)) {
          continue;
        }
        faceNormals.push(normal.clone());

        const indices: number[] = [];
        for (let m = 0; m < n; m++) {
          if (Math.abs(normal.dot(vertices[m]) - planeD) <= eps) indices.push(m);
        }
        if (indices.length < 3) continue;

        const faceCenter = new THREE.Vector3();
        indices.forEach((m) => faceCenter.add(vertices[m]));
        faceCenter.divideScalar(indices.length);
        const u = new THREE.Vector3()
          .subVectors(vertices[indices[0]], faceCenter)
          .projectOnPlane(normal)
          .normalize();
        const w = new THREE.Vector3().crossVectors(normal, u);
        indices.sort((ia, ib) => {
          const da = new THREE.Vector3().subVectors(vertices[ia], faceCenter);
          const db = new THREE.Vector3().subVectors(vertices[ib], faceCenter);
          return (
            Math.atan2(da.dot(w), da.dot(u)) - Math.atan2(db.dot(w), db.dot(u))
          );
        });

        faces.push(indices);
      }
    }
  }

  return faces;
}

function newellNormal(vertices: THREE.Vector3[], indices: number[]) {
  const n = new THREE.Vector3();
  for (let i = 0; i < indices.length; i++) {
    const a = vertices[indices[i]];
    const b = vertices[indices[(i + 1) % indices.length]];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.normalize();
}

function buildRawSolid(sides: DieSides): {
  vertices: THREE.Vector3[];
  faceIndices: number[][];
} {
  if (sides === 4) {
    // Tetraedro regular
    return {
      vertices: [v3(1, 1, 1), v3(-1, -1, 1), v3(-1, 1, -1), v3(1, -1, -1)],
      faceIndices: [
        [1, 2, 3],
        [0, 3, 2],
        [0, 1, 3],
        [0, 2, 1],
      ],
    };
  }

  if (sides === 6) {
    // Cubo
    const vertices: THREE.Vector3[] = [];
    for (const x of [-1, 1])
      for (const y of [-1, 1]) for (const z of [-1, 1]) vertices.push(v3(x, y, z));
    return { vertices, faceIndices: facesFromVertices(vertices) };
  }

  if (sides === 8) {
    // Octaedro
    const vertices = [
      v3(1, 0, 0),
      v3(-1, 0, 0),
      v3(0, 1, 0),
      v3(0, -1, 0),
      v3(0, 0, 1),
      v3(0, 0, -1),
    ];
    return { vertices, faceIndices: facesFromVertices(vertices) };
  }

  if (sides === 10) {
    // Trapezoedro pentagonal (d10). A relação a = H·tan²(18°) garante
    // que as 10 pipas (faces) sejam planas, como num d10 real.
    const r = 1;
    const H = 1.25;
    const a = H * Math.tan(THREE.MathUtils.degToRad(18)) ** 2;
    const vertices: THREE.Vector3[] = [v3(0, H, 0), v3(0, -H, 0)];
    for (let k = 0; k < 5; k++) {
      const au = THREE.MathUtils.degToRad(36 + 72 * k);
      vertices.push(v3(r * Math.cos(au), a, r * Math.sin(au)));
      const al = THREE.MathUtils.degToRad(72 * k);
      vertices.push(v3(r * Math.cos(al), -a, r * Math.sin(al)));
    }
    return { vertices, faceIndices: facesFromVertices(vertices) };
  }

  if (sides === 12) {
    // Dodecaedro
    const vertices: THREE.Vector3[] = [];
    for (const x of [-1, 1])
      for (const y of [-1, 1]) for (const z of [-1, 1]) vertices.push(v3(x, y, z));
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        vertices.push(v3(0, x / PHI, y * PHI));
        vertices.push(v3(x / PHI, y * PHI, 0));
        vertices.push(v3(x * PHI, 0, y / PHI));
      }
    return { vertices, faceIndices: facesFromVertices(vertices) };
  }

  // d20: Icosaedro
  const vertices: THREE.Vector3[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      vertices.push(v3(0, x, y * PHI));
      vertices.push(v3(x, y * PHI, 0));
      vertices.push(v3(x * PHI, 0, y));
    }
  return { vertices, faceIndices: facesFromVertices(vertices) };
}

function createFaceTexture(value: number): THREE.CanvasTexture {
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível');

  // Marfim com leve vinheta
  const base = ctx.createRadialGradient(
    size * 0.5,
    size * 0.42,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.74
  );
  base.addColorStop(0, '#fcf7ea');
  base.addColorStop(0.62, '#f1e7d1');
  base.addColorStop(1, '#d8c9a8');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Moldura discreta
  ctx.strokeStyle = 'rgba(122, 92, 42, 0.4)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, size - 12, size - 12);
  ctx.strokeStyle = 'rgba(122, 92, 42, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  // Número em tinta escura de alto contraste
  ctx.fillStyle = '#1c1917';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const isTwoDigits = value >= 10;
  ctx.font = `bold ${isTwoDigits ? 74 : 90}px Georgia, "Times New Roman", serif`;
  ctx.fillText(String(value), size / 2, size / 2 + 5);

  // Losango ornamental sutil sob o número
  ctx.fillStyle = 'rgba(122, 92, 42, 0.35)';
  ctx.beginPath();
  ctx.moveTo(size / 2, size - 30);
  ctx.lineTo(size / 2 + 6, size - 24);
  ctx.lineTo(size / 2, size - 18);
  ctx.lineTo(size / 2 - 6, size - 24);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function buildDieGeometry(
  vertices: THREE.Vector3[],
  faces: DieFaceDef[]
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const geometry = new THREE.BufferGeometry();
  let offset = 0;

  faces.forEach((face, faceIndex) => {
    const pts = face.indices.map((i) => vertices[i]);
    const center = new THREE.Vector3();
    pts.forEach((p) => center.add(p));
    center.divideScalar(pts.length);

    const n = face.normal;
    const tangent = new THREE.Vector3()
      .subVectors(pts[1], pts[0])
      .projectOnPlane(n)
      .normalize();
    const bitangent = new THREE.Vector3().crossVectors(n, tangent).normalize();

    let maxR = 0;
    pts.forEach((p) => {
      const d = new THREE.Vector3().subVectors(p, center);
      maxR = Math.max(maxR, Math.abs(d.dot(tangent)), Math.abs(d.dot(bitangent)));
    });
    const scale = 1 / (2 * Math.max(maxR, 1e-4) * 1.07);

    for (let i = 1; i < pts.length - 1; i++) {
      [pts[0], pts[i], pts[i + 1]].forEach((p) => {
        positions.push(p.x, p.y, p.z);
        const d = new THREE.Vector3().subVectors(p, center);
        uvs.push(0.5 + d.dot(tangent) * scale, 0.5 + d.dot(bitangent) * scale);
      });
    }

    const count = (pts.length - 2) * 3;
    geometry.addGroup(offset, count, faceIndex);
    offset += count;
  });

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function getBlueprint(sides: DieSides): DieBlueprint {
  const cached = blueprintCache.get(sides);
  if (cached) return cached;

  const raw = buildRawSolid(sides);

  // Centraliza e normaliza o porte
  const center = new THREE.Vector3();
  raw.vertices.forEach((v) => center.add(v));
  center.divideScalar(raw.vertices.length);
  let maxLen = 0;
  raw.vertices.forEach((v) => {
    maxLen = Math.max(maxLen, v.clone().sub(center).length());
  });
  const scale = DIE_RADIUS / Math.max(maxLen, 1e-6);
  const vertices = raw.vertices.map((v) => v.clone().sub(center).multiplyScalar(scale));

  // Normais para fora + ordem CCW vista de fora
  const faces: DieFaceDef[] = raw.faceIndices.map((rawIndices) => {
    let indices = [...rawIndices];
    let normal = newellNormal(vertices, indices);
    const faceCenter = new THREE.Vector3();
    indices.forEach((i) => faceCenter.add(vertices[i]));
    faceCenter.divideScalar(indices.length);
    if (normal.dot(faceCenter) < 0) {
      indices = indices.reverse();
      normal = normal.clone().negate();
    }
    return { indices, normal };
  });

  // Valores das faces (faces opostas somam lados + 1)
  let faceValues: number[];
  if (sides === 6) {
    // Ordena pelas normais (+X, -X, +Y, -Y, +Z, -Z) para fixar 1 oposto a 6
    const axisOrder = [
      v3(1, 0, 0),
      v3(-1, 0, 0),
      v3(0, 1, 0),
      v3(0, -1, 0),
      v3(0, 0, 1),
      v3(0, 0, -1),
    ];
    const ordered = new Array<number>(6).fill(0);
    const axisValues = [2, 5, 1, 6, 3, 4];
    axisOrder.forEach((axis, axisIndex) => {
      const faceIndex = faces.findIndex((f) => f.normal.dot(axis) > 0.999);
      if (faceIndex >= 0) ordered[faceIndex] = axisValues[axisIndex];
    });
    faceValues = ordered;
  } else {
    faceValues = new Array(faces.length).fill(0);
    let next = 1;
    faces.forEach((face, i) => {
      if (faceValues[i]) return;
      faceValues[i] = next;
      const opposite = faces.findIndex(
        (other, j) =>
          !faceValues[j] && j !== i && other.normal.dot(face.normal) < -0.999
      );
      if (opposite >= 0) faceValues[opposite] = sides + 1 - next;
      next++;
    });
  }

  const geometry = buildDieGeometry(vertices, faces);
  const textures = faceValues.map((value) => createFaceTexture(value));

  const blueprint: DieBlueprint = {
    sides,
    vertices,
    faces,
    faceValues,
    geometry,
    textures,
  };
  blueprintCache.set(sides, blueprint);
  return blueprint;
}

function getConvexShape(sides: DieSides): CANNON.ConvexPolyhedron {
  const cached = convexShapeCache.get(sides);
  if (cached) return cached;
  const bp = getBlueprint(sides);
  const shape = new CANNON.ConvexPolyhedron({
    vertices: bp.vertices.map((v) => new CANNON.Vec3(v.x, v.y, v.z)),
    faces: bp.faces.map((f) => [...f.indices]),
  });
  convexShapeCache.set(sides, shape);
  return shape;
}

function createDieBody(sides: DieSides): CANNON.Body {
  const body = new CANNON.Body({
    mass: 1,
    linearDamping: 0.18,
    angularDamping: 0.3,
  });
  if (sides === 6) {
    body.addShape(new CANNON.Box(new CANNON.Vec3(D6_HALF, D6_HALF, D6_HALF)));
  } else {
    body.addShape(getConvexShape(sides));
  }
  return body;
}

function createDieMaterials(sides: DieSides): THREE.MeshStandardMaterial[] {
  return getBlueprint(sides).textures.map(
    (texture) =>
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.48,
        metalness: 0.03,
      })
  );
}

/* -------------------------------------------------------------------------- */
/*  Aparência da bandeja                                                      */
/* -------------------------------------------------------------------------- */

function createFeltTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível');

  const base = ctx.createRadialGradient(512, 512, 30, 512, 512, 540);
  base.addColorStop(0, '#16402f');
  base.addColorStop(0.5, '#0f2c21');
  base.addColorStop(1, '#081711');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Textura de feltro
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = Math.random() * 0.05;
    ctx.fillStyle =
      Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Emblema arcano discreto no centro
  const brass = (alpha: number) => `rgba(212, 168, 83, ${alpha})`;
  ctx.save();
  ctx.translate(512, 512);

  ctx.strokeStyle = brass(0.6);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 330, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = brass(0.42);
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, 354, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(0, 0, 268, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Pentagrama
  ctx.strokeStyle = brass(0.5);
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI * 2) / 5;
    const x = Math.cos(ang) * 268;
    const y = Math.sin(ang) * 268;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Triângulo interno
  ctx.strokeStyle = brass(0.55);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    const x = Math.cos(ang) * 118;
    const y = Math.sin(ang) * 118;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  // Marcações radiais
  ctx.strokeStyle = brass(0.38);
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 60; i++) {
    const ang = (i * Math.PI * 2) / 60;
    const inner = i % 5 === 0 ? 336 : 344;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner);
    ctx.lineTo(Math.cos(ang) * 352, Math.sin(ang) * 352);
    ctx.stroke();
  }

  // Pontos nos vértices do pentagrama
  ctx.fillStyle = brass(0.46);
  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * 268, Math.sin(ang) * 268, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function buildTray(scene: THREE.Scene, world: CANNON.World) {
  // Feltro hexagonal
  const floorGeo = new THREE.CircleGeometry(TRAY_RADIUS, 6);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshStandardMaterial({
      map: createFeltTexture(),
      roughness: 0.96,
      metalness: 0,
    })
  );
  scene.add(floor);

  // Piso físico
  const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);

  const wood = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    roughness: 0.62,
    metalness: 0.12,
  });
  const darkWood = new THREE.MeshStandardMaterial({
    color: 0x24150e,
    roughness: 0.72,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc79a4a,
    roughness: 0.34,
    metalness: 0.85,
  });

  // Moldura hexagonal da base
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(TRAY_RADIUS + 0.34, TRAY_RADIUS + 0.56, 0.5, 6),
    darkWood
  );
  rim.position.y = -0.28;
  rim.rotation.y = Math.PI / 6;
  scene.add(rim);

  const rimTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(TRAY_RADIUS + 0.37, TRAY_RADIUS + 0.4, 0.08, 6),
    brassMat
  );
  rimTrim.position.y = -0.02;
  rimTrim.rotation.y = Math.PI / 6;
  scene.add(rimTrim);

  // Paredes inclinadas para dentro + contenção física invisível mais alta
  // (impede que um dado lançado com força pule para fora da bandeja)
  const yAxis = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let k = 0; k < 6; k++) {
    const phi = (k * Math.PI) / 3 + Math.PI / 6;
    const cageYaw = Math.PI / 2 - phi;
    const cageRadius = TRAY_APOTHEM + 0.02 + 0.15;
    const cage = new CANNON.Body({ mass: 0 });
    cage.addShape(
      new CANNON.Box(
        new CANNON.Vec3((WALL_LENGTH + 0.4) / 2, 4.5, 0.15)
      )
    );
    cage.position.set(
      Math.cos(phi) * cageRadius,
      4.0,
      Math.sin(phi) * cageRadius
    );
    cage.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), cageYaw);
    world.addBody(cage);
    const yaw = Math.PI / 2 - phi;
    const qYaw = new THREE.Quaternion().setFromAxisAngle(yAxis, yaw);
    const qTilt = new THREE.Quaternion().setFromAxisAngle(xAxis, -WALL_TILT);
    const q = qYaw.clone().multiply(qTilt);

    const radius = TRAY_APOTHEM + WALL_THICKNESS / 2;
    const pos = new THREE.Vector3(
      Math.cos(phi) * radius,
      WALL_HEIGHT / 2,
      Math.sin(phi) * radius
    );

    const group = new THREE.Group();
    group.position.copy(pos);
    group.quaternion.copy(q);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_LENGTH, WALL_HEIGHT, WALL_THICKNESS),
      wood
    );
    group.add(wall);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_LENGTH + 0.04, 0.1, WALL_THICKNESS + 0.12),
      brassMat
    );
    cap.position.y = WALL_HEIGHT / 2 + 0.03;
    group.add(cap);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_LENGTH + 0.02, 0.08, WALL_THICKNESS + 0.06),
      brassMat
    );
    trim.position.y = -WALL_HEIGHT / 2 + 0.1;
    group.add(trim);

    scene.add(group);

    const body = new CANNON.Body({ mass: 0 });
    body.addShape(
      new CANNON.Box(
        new CANNON.Vec3(WALL_LENGTH / 2, WALL_HEIGHT / 2, WALL_THICKNESS / 2)
      )
    );
    body.position.set(pos.x, pos.y, pos.z);
    body.quaternion.set(q.x, q.y, q.z, q.w);
    world.addBody(body);
  }

  // Luzes (suaves: o feltro precisa continuar verde-escuro)
  scene.add(new THREE.HemisphereLight(0xf2f7f0, 0x081410, 0.55));
  const keyLight = new THREE.DirectionalLight(0xfff3df, 0.95);
  keyLight.position.set(-4, 12, 6);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x8fd4b8, 0.3);
  fillLight.position.set(6, 6, -8);
  scene.add(fillLight);
  const warmGlow = new THREE.PointLight(0xffcf8a, 3.5, 16, 2);
  warmGlow.position.set(0, 8, 2);
  scene.add(warmGlow);
}

/* -------------------------------------------------------------------------- */
/*  Tom dos dados                                                             */
/* -------------------------------------------------------------------------- */

const TONES: Record<
  DieTone,
  { color: number; emissive: number; emissiveIntensity: number }
> = {
  ivory: { color: 0xffffff, emissive: 0x000000, emissiveIntensity: 0 },
  risk: { color: 0xff9d8f, emissive: 0x3a0c06, emissiveIntensity: 0.35 },
  success: { color: 0xffd98f, emissive: 0x4a3305, emissiveIntensity: 0.45 },
  bane: { color: 0xff8578, emissive: 0x4a0d08, emissiveIntensity: 0.4 },
};

/* -------------------------------------------------------------------------- */
/*  Componente                                                                */
/* -------------------------------------------------------------------------- */

interface DieEntry {
  id: string;
  sides: DieSides;
  risk: boolean;
  tone: DieTone;
  value: number;
  locked: boolean;
  settled: boolean;
  calmTime: number;
  age: number;
  mesh: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  body: CANNON.Body;
}

interface TrayApi {
  throwPool: (sides: DieSides, count: number, risk?: boolean) => void;
  pushMisses: () => void;
  clear: () => void;
  getDice: () => TrayDieResult[];
  spawn: (sides: DieSides, x: number, z: number, risk: boolean) => void;
}

const DIE_GLYPH_POINTS: Record<DieSides, string> = {
  4: '10,2 18,17 2,17',
  6: '3.5,3.5 16.5,3.5 16.5,16.5 3.5,16.5',
  8: '10,1.5 18.5,10 10,18.5 1.5,10',
  10: '10,1.5 17.5,8 14,18.5 6,18.5 2.5,8',
  12: '10,2 18,8.5 15,18 5,18 2,8.5',
  20: '10,1.5 17.5,6 17.5,14 10,18.5 2.5,14 2.5,6',
};

const DieGlyph: React.FC<{ sides: DieSides }> = ({ sides }) => (
  <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
    <polygon
      points={DIE_GLYPH_POINTS[sides]}
      fill="rgba(27, 46, 36, 0.95)"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

export const DiceTray3D = forwardRef<DiceTray3DHandle, DiceTray3DProps>(
  (
    {
      onSettle,
      onRollingChange,
      onClear,
      initialDice,
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasHostRef = useRef<HTMLDivElement | null>(null);
    const apiRef = useRef<TrayApi | null>(null);

    const onSettleRef = useRef(onSettle);
    const onRollingChangeRef = useRef(onRollingChange);
    const initialDiceRef = useRef(initialDice);
    onSettleRef.current = onSettle;
    onRollingChangeRef.current = onRollingChange;
    initialDiceRef.current = initialDice;

    const [hasDice, setHasDice] = useState(false);
    const [rollingUi, setRollingUi] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [draggingSides, setDraggingSides] = useState<DieSides | null>(null);
    const [riskMode, setRiskMode] = useState(false);
    const riskModeRef = useRef(riskMode);
    riskModeRef.current = riskMode;

    useImperativeHandle(
      ref,
      () => ({
        throwPool: (sides, count, risk) => apiRef.current?.throwPool(sides, count, risk),
        pushMisses: () => apiRef.current?.pushMisses(),
        clear: () => apiRef.current?.clear(),
        getDice: () => apiRef.current?.getDice() ?? [],
      }),
      []
    );

    /* --------------------------- Cena, física e loop -------------------------- */
    useEffect(() => {
      const container = containerRef.current;
      const host = canvasHostRef.current;
      if (!container || !host) return;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;display:block;';
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
      const cameraTarget = new THREE.Vector3(0, 0.05, 0);
      // Câmera alta o bastante para nenhum dado ficar escondido atrás da parede próxima
      const cameraDir = new THREE.Vector3(0, 1.9, 1.0).normalize();

      const fitCamera = () => {
        const width = Math.max(container.clientWidth, 1);
        const height = Math.max(container.clientHeight, 1);
        const aspect = width / height;
        renderer.setSize(width, height, false);
        camera.aspect = aspect;
        const distance = 17.2 * Math.max(1, 1.12 / aspect);
        camera.position.copy(cameraTarget).addScaledVector(cameraDir, distance);
        camera.lookAt(cameraTarget);
        camera.updateProjectionMatrix();
      };
      fitCamera();

      const resizeObserver = new ResizeObserver(fitCamera);
      resizeObserver.observe(container);

      // Física
      const world = new CANNON.World({
        gravity: new CANNON.Vec3(0, GRAVITY, 0),
      });
      world.broadphase = new CANNON.SAPBroadphase(world);
      world.allowSleep = false;
      world.defaultContactMaterial.friction = 0.4;
      world.defaultContactMaterial.restitution = 0.22;
      const solver = world.solver as CANNON.GSSolver;
      solver.iterations = 14;

      buildTray(scene, world);

      const entries: DieEntry[] = [];
      let idCounter = 0;
      let pendingNotify = false;
      let rolling = false;
      let disposed = false;

      const applyTone = (entry: DieEntry, tone: DieTone) => {
        entry.tone = tone;
        const preset = TONES[tone];
        entry.materials.forEach((material) => {
          material.color.setHex(preset.color);
          material.emissive.setHex(preset.emissive);
          material.emissiveIntensity = preset.emissiveIntensity;
        });
      };

      const valueTone = (entry: DieEntry, value: number): DieTone => {
        if (value === 6) return 'success';
        if (value === 1) return 'bane';
        return entry.risk ? 'risk' : 'ivory';
      };

      const snapshot = (): TrayDieResult[] =>
        entries.map((e) => ({
          id: e.id,
          sides: e.sides,
          value: e.value,
          locked: e.locked,
        }));

      const markPending = () => {
        pendingNotify = true;
        if (!rolling) {
          rolling = true;
          setRollingUi(true);
          onRollingChangeRef.current(true);
        }
      };

      const setBodyDynamic = (body: CANNON.Body) => {
        body.type = CANNON.Body.DYNAMIC;
        body.updateMassProperties();
        body.wakeUp();
      };

      const setBodyStatic = (body: CANNON.Body) => {
        body.type = CANNON.Body.STATIC;
        body.updateMassProperties();
        body.velocity.setZero();
        body.angularVelocity.setZero();
      };

      const clearDice = () => {
        for (const entry of entries) {
          scene.remove(entry.mesh);
          entry.materials.forEach((m) => m.dispose());
          world.removeBody(entry.body);
        }
        entries.length = 0;
        pendingNotify = false;
        if (rolling) {
          rolling = false;
          setRollingUi(false);
          onRollingChangeRef.current(false);
        }
        setHasDice(false);
      };

      const spawnDie = (
        sides: DieSides,
        x: number,
        z: number,
        risk: boolean,
        startY = 5.6
      ) => {
        const materials = createDieMaterials(sides);
        const mesh = new THREE.Mesh(getBlueprint(sides).geometry, materials);
        scene.add(mesh);

        const body = createDieBody(sides);
        body.position.set(x, startY, z);
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI * 2
          )
        );
        body.quaternion.set(q.x, q.y, q.z, q.w);
        body.velocity.set(
          (Math.random() - 0.5) * 4.5 - x * 0.35,
          -0.6 - Math.random() * 1.6,
          (Math.random() - 0.5) * 4.5 - z * 0.35
        );
        body.angularVelocity.set(
          (Math.random() - 0.5) * 22,
          (Math.random() - 0.5) * 22,
          (Math.random() - 0.5) * 22
        );
        world.addBody(body);

        const entry: DieEntry = {
          id: `die-${++idCounter}`,
          sides,
          risk,
          tone: 'ivory',
          value: 0,
          locked: false,
          settled: false,
          calmTime: 0,
          age: 0,
          mesh,
          materials,
          body,
        };
        applyTone(entry, risk ? 'risk' : 'ivory');
        mesh.position.set(body.position.x, body.position.y, body.position.z);
        mesh.quaternion.copy(q);

        entries.push(entry);
        markPending();
        setHasDice(true);
      };

      const settleDie = (entry: DieEntry) => {
        const bp = getBlueprint(entry.sides);
        const body = entry.body;
        const q = new THREE.Quaternion(
          body.quaternion.x,
          body.quaternion.y,
          body.quaternion.z,
          body.quaternion.w
        );

        // Face mais voltada para cima (d4: face de baixo apoia no piso)
        let bestIndex = 0;
        let bestScore = -Infinity;
        const worldNormal = new THREE.Vector3();
        bp.faces.forEach((face, index) => {
          worldNormal.copy(face.normal).applyQuaternion(q);
          const score = entry.sides === 4 ? -worldNormal.y : worldNormal.y;
          if (score > bestScore) {
            bestScore = score;
            bestIndex = index;
          }
        });

        // Encaixa a face vencedora na horizontal para leitura limpa
        const currentNormal = bp.faces[bestIndex].normal
          .clone()
          .applyQuaternion(q);
        const target = new THREE.Vector3(0, entry.sides === 4 ? -1 : 1, 0);
        const delta = new THREE.Quaternion().setFromUnitVectors(currentNormal, target);
        const snapped = delta.multiply(q).normalize();

        body.quaternion.set(snapped.x, snapped.y, snapped.z, snapped.w);
        setBodyStatic(body);

        entry.mesh.position.set(body.position.x, body.position.y, body.position.z);
        entry.mesh.quaternion.copy(snapped);

        entry.value = bp.faceValues[bestIndex];
        entry.settled = true;
        entry.locked = false;
        applyTone(entry, valueTone(entry, entry.value));
      };

      const placeRestoredDie = (die: DiceTrayInitialDie, index: number) => {
        const bp = getBlueprint(die.sides);
        const faceIndex = bp.faceValues.indexOf(die.value);
        if (faceIndex < 0) return;

        const target = new THREE.Vector3(0, die.sides === 4 ? -1 : 1, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(
          bp.faces[faceIndex].normal,
          target
        );

        let minY = Infinity;
        bp.vertices.forEach((v) => {
          minY = Math.min(minY, v.clone().applyQuaternion(q).y);
        });

        // Espiral com espaçamento suficiente para os dados não se sobreporem
        const r = Math.min(3.25, 1.02 * Math.sqrt(index + 1.1));
        const ang = index * 2.39996;
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;

        const materials = createDieMaterials(die.sides);
        const mesh = new THREE.Mesh(bp.geometry, materials);
        scene.add(mesh);

        const body = createDieBody(die.sides);
        body.position.set(x, -minY + 0.003, z);
        body.quaternion.set(q.x, q.y, q.z, q.w);
        setBodyStatic(body);
        world.addBody(body);

        mesh.position.set(x, -minY + 0.003, z);
        mesh.quaternion.copy(q);

        const entry: DieEntry = {
          id: `die-${++idCounter}`,
          sides: die.sides,
          risk: false,
          tone: 'ivory',
          value: die.value,
          locked: Boolean(die.locked),
          settled: true,
          calmTime: 0,
          age: 0,
          mesh,
          materials,
          body,
        };
        applyTone(entry, valueTone(entry, die.value));
        entries.push(entry);
      };

      const throwPool = (sides: DieSides, count: number, risk = false) => {
        clearDice();
        const total = Math.max(1, Math.floor(count));
        for (let i = 0; i < total; i++) {
          const r = 0.55 * Math.sqrt(i + 0.6) * 0.95 + Math.random() * 0.18;
          const ang = i * 2.39996 + Math.random() * 0.4;
          spawnDie(
            sides,
            Math.cos(ang) * r * 1.08,
            Math.sin(ang) * r * 0.9,
            risk,
            5.1 + i * 0.24
          );
        }
      };

      const pushMisses = () => {
        let moved = 0;
        for (const entry of entries) {
          if (!entry.settled) continue;
          if (entry.value === 1 || entry.value === 6) {
            // 6 (sucesso) e 1 (azar) ficam travados na bandeja
            entry.locked = true;
            applyTone(entry, entry.value === 6 ? 'success' : 'bane');
            continue;
          }
          entry.locked = false;
          entry.settled = false;
          entry.calmTime = 0;
          entry.age = 0;
          const body = entry.body;
          setBodyDynamic(body);
          const dir = Math.random() * Math.PI * 2;
          const horizontal = 2.2 + Math.random() * 2.4;
          body.velocity.set(
            Math.cos(dir) * horizontal,
            6.4 + Math.random() * 2.0,
            Math.sin(dir) * horizontal
          );
          body.angularVelocity.set(
            (Math.random() - 0.5) * 26,
            (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 26
          );
          applyTone(entry, entry.risk ? 'risk' : 'ivory');
          moved++;
        }
        if (moved > 0) markPending();
      };

      // Restaura dados existentes (ex.: alternância 2D -> 3D)
      const initial = initialDiceRef.current;
      if (initial && initial.length > 0) {
        initial.forEach((die, index) => placeRestoredDie(die, index));
        if (entries.length > 0) setHasDice(true);
      }

      apiRef.current = {
        throwPool,
        pushMisses,
        clear: clearDice,
        getDice: snapshot,
        spawn: (sides, x, z, risk) => spawnDie(sides, x, z, risk),
      };

      /* --------------------------------- Loop --------------------------------- */
      let rafId = 0;
      let last = performance.now();
      const tempQuat = new THREE.Quaternion();

      const tick = (now: number) => {
        if (disposed) return;
        rafId = requestAnimationFrame(tick);

        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;

        if (entries.length > 0) {
          let hasUnsettled = false;
          for (const entry of entries) {
            if (!entry.settled) {
              hasUnsettled = true;
              break;
            }
          }
          if (hasUnsettled) {
            world.step(1 / 60, dt, 4);

            for (const entry of entries) {
              if (entry.settled) continue;
              const body = entry.body;
              const p = body.position;

              // Segurança: dado que escapou volta para cima da bandeja
              if (p.y < -1.5 || Math.abs(p.x) > 16 || Math.abs(p.z) > 16) {
                body.position.set(0, 6, 0);
                body.velocity.set(
                  (Math.random() - 0.5) * 3,
                  -1,
                  (Math.random() - 0.5) * 3
                );
                body.angularVelocity.set(
                  (Math.random() - 0.5) * 14,
                  (Math.random() - 0.5) * 14,
                  (Math.random() - 0.5) * 14
                );
                entry.age = 0;
                entry.calmTime = 0;
                continue;
              }

              entry.age += dt;
              const calm =
                body.velocity.length() < CALM_LINEAR &&
                body.angularVelocity.length() < CALM_ANGULAR &&
                p.y < 2.4;
              entry.calmTime = calm ? entry.calmTime + dt : 0;

              if (
                (entry.calmTime > CALM_TIME && entry.age > 0.5) ||
                entry.age > MAX_DIE_AGE
              ) {
                settleDie(entry);
              } else {
                entry.mesh.position.set(p.x, p.y, p.z);
                tempQuat.set(
                  body.quaternion.x,
                  body.quaternion.y,
                  body.quaternion.z,
                  body.quaternion.w
                );
                entry.mesh.quaternion.copy(tempQuat);
              }
            }
          }

          if (pendingNotify && entries.every((e) => e.settled)) {
            pendingNotify = false;
            rolling = false;
            setRollingUi(false);
            onRollingChangeRef.current(false);
            onSettleRef.current(snapshot());
          }
        }

        renderer.render(scene, camera);
      };
      rafId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        apiRef.current = null;
        for (const entry of entries) {
          entry.materials.forEach((m) => m.dispose());
        }
        entries.length = 0;
        renderer.dispose();
        if (renderer.domElement.parentElement === host) {
          host.removeChild(renderer.domElement);
        }
      };
    }, []);

    /* ------------------------------ Interações ------------------------------ */

    const handleDragStart = (event: React.DragEvent, sides: DieSides) => {
      event.dataTransfer.setData(DND_MIME, String(sides));
      event.dataTransfer.setData('text/plain', `d${sides}`);
      event.dataTransfer.effectAllowed = 'copy';
      setDraggingSides(sides);
    };

    const handleDragOver = (event: React.DragEvent) => {
      const types = Array.from(event.dataTransfer.types ?? []);
      if (draggingSides !== null || types.includes(DND_MIME)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        if (!dragOver) setDragOver(true);
      }
    };

    const handleDragLeave = (event: React.DragEvent) => {
      const next = event.relatedTarget as Node | null;
      if (!next || !event.currentTarget.contains(next)) {
        setDragOver(false);
      }
    };

    const handleDrop = (event: React.DragEvent) => {
      event.preventDefault();
      setDragOver(false);
      setDraggingSides(null);

      const raw =
        event.dataTransfer.getData(DND_MIME) ||
        event.dataTransfer.getData('text/plain');
      const sides = Number(raw.replace(/^d/i, '')) as DieSides;
      if (!SIDES_LIST.includes(sides)) return;

      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const sidebarWidth = 48;
      const canvasWidth = Math.max(1, rect.width - sidebarWidth);
      const fx = Math.min(
        1,
        Math.max(0, (event.clientX - rect.left - sidebarWidth) / canvasWidth)
      );
      const fy = Math.min(
        1,
        Math.max(0, (event.clientY - rect.top) / rect.height)
      );

      let x = (fx - 0.5) * 7.0;
      let z = (fy - 0.5) * 5.6;
      const radius = Math.hypot(x, z);
      if (radius > 3.4) {
        x *= 3.4 / radius;
        z *= 3.4 / radius;
      }

      apiRef.current?.spawn(sides, x, z, riskModeRef.current);
    };

    const handleSidebarClick = (sides: DieSides) => {
      // Fallback para toque: clicar adiciona o dado na bandeja
      const x = (Math.random() - 0.5) * 2.8;
      const z = (Math.random() - 0.5) * 2.2;
      apiRef.current?.spawn(sides, x, z, riskModeRef.current);
    };

    const handleClearClick = () => {
      apiRef.current?.clear();
      onClear?.();
    };

    return (
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{ height: TRAY_BACKGROUND_HEIGHT }}
        className={`relative flex w-full select-none overflow-hidden rounded-2xl border border-brass-500/40 bg-[radial-gradient(circle_at_50%_30%,#1b2e24,#0a1510_75%)] shadow-[inset_0_2px_12px_rgba(0,0,0,0.55)] transition-shadow ${
          dragOver ? 'ring-2 ring-brass-400' : ''
        } ${className}`}
      >
        {/* Seletor lateral de dados */}
        <div className="relative z-10 flex w-12 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-brass-500/25 bg-argus-950/85 px-1 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span
            className="mb-0.5 flex h-3 items-center font-mono text-[7px] font-bold uppercase tracking-widest text-brass-400/60"
            aria-hidden="true"
          >
            Dados
          </span>
          {SIDES_LIST.map((sides) => {
            const isDefault = sides === 6;
            return (
              <button
                key={sides}
                type="button"
                draggable
                onDragStart={(e) => handleDragStart(e, sides)}
                onDragEnd={() => setDraggingSides(null)}
                onClick={() => handleSidebarClick(sides)}
                title={`Arraste (ou clique) para jogar um d${sides}`}
                aria-label={`Dado d${sides}: arraste para a bandeja ou clique para adicionar`}
                className={`flex w-10 shrink-0 cursor-grab flex-col items-center gap-0.5 rounded-lg border py-0.5 transition active:cursor-grabbing ${
                  isDefault
                    ? 'border-brass-500/70 bg-argus-800 text-brass-400 shadow-[0_1px_6px_rgba(0,0,0,0.4)] hover:bg-argus-700'
                    : 'border-transparent bg-transparent text-parchment-200/55 hover:border-brass-500/30 hover:bg-argus-900 hover:text-brass-400'
                } ${draggingSides === sides ? 'opacity-60' : ''}`}
              >
                <DieGlyph sides={sides} />
                <span className="font-mono text-[9px] font-bold leading-none">
                  d{sides}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setRiskMode((prev) => !prev)}
            aria-pressed={riskMode}
            title="Dado de risco: novos dados entram avermelhados na bandeja"
            className={`mt-auto flex w-10 shrink-0 flex-col items-center gap-0.5 rounded-lg border py-0.5 transition ${
              riskMode
                ? 'border-red-400/70 bg-red-900/50 text-red-200'
                : 'border-transparent text-parchment-200/45 hover:border-red-400/30 hover:text-red-200'
            }`}
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono text-[8px] font-bold uppercase leading-none">
              Risco
            </span>
          </button>
        </div>

        {/* Área 3D */}
        <div className="relative min-w-0 flex-1">
          <div ref={canvasHostRef} className="absolute inset-0" />

          {!hasDice && (
            <div className="pointer-events-none absolute inset-0 flex items-end justify-center p-3 pb-4">
              <div className="max-w-[230px] rounded-xl border border-brass-500/25 bg-argus-950/70 px-4 py-2.5 text-center backdrop-blur-[2px]">
                <p className="text-[11px] font-medium leading-snug text-parchment-100/90">
                  Arraste um dado da coluna para a bandeja
                </p>
                <p className="mt-1 font-mono text-[9px] leading-snug text-brass-400/80">
                  ou clique em Rolar para jogar a parada
                </p>
              </div>
            </div>
          )}

          {rollingUi && (
            <div className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full border border-brass-500/40 bg-argus-950/80 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-400 backdrop-blur-[2px]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brass-400" />
              Rolando...
            </div>
          )}

          {dragOver && (
            <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-brass-400 bg-argus-950/35">
              <span className="rounded-lg border border-brass-400/50 bg-argus-950/90 px-3 py-1.5 font-mono text-[10px] font-semibold text-brass-400">
                Solte o dado na bandeja
              </span>
            </div>
          )}

          {hasDice && (
            <button
              type="button"
              onClick={handleClearClick}
              title="Limpar bandeja"
              className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-lg border border-brass-500/30 bg-argus-950/80 px-2 py-1 font-mono text-[9px] font-semibold text-parchment-100/80 backdrop-blur-[2px] transition hover:border-brass-400/60 hover:text-brass-400"
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              Limpar bandeja
            </button>
          )}
        </div>
      </div>
    );
  }
);

DiceTray3D.displayName = 'DiceTray3D';
