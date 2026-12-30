import * as THREE from 'three';
import { Color, PieceType } from '../game/types';

export interface PieceMaterialSet {
  whiteBody: THREE.MeshBasicMaterial;
  whiteAccent: THREE.MeshBasicMaterial;
  whiteOutline: THREE.MeshBasicMaterial;
  whiteEdgeLine: THREE.LineBasicMaterial;
  blackBody: THREE.MeshBasicMaterial;
  blackAccent: THREE.MeshBasicMaterial;
  blackOutline: THREE.MeshBasicMaterial;
  blackEdgeLine: THREE.LineBasicMaterial;
  feltWhite: THREE.MeshBasicMaterial;
  feltBlack: THREE.MeshBasicMaterial;
  dispose: () => void;
}

interface OutlinedPart {
  geo: THREE.BufferGeometry;
  outline: THREE.BufferGeometry;
  edge?: THREE.EdgesGeometry;
}

export interface PieceGeometryBank {
  feltPad: THREE.CylinderGeometry;
  pawnBody: OutlinedPart;
  pawnHead: OutlinedPart;
  pawnCollar: OutlinedPart;
  rookBody: OutlinedPart;
  rookCap: OutlinedPart;
  rookMerlon: OutlinedPart;
  rookRing: OutlinedPart;
  bishopBody: OutlinedPart;
  bishopMiter: OutlinedPart;
  bishopFinial: OutlinedPart;
  bishopCollar: OutlinedPart;
  queenBody: OutlinedPart;
  queenCap: OutlinedPart;
  queenCoronetPoint: OutlinedPart;
  queenFinial: OutlinedPart;
  queenCollar: OutlinedPart;
  kingBody: OutlinedPart;
  kingCrownRim: OutlinedPart;
  kingCrownArch: OutlinedPart;
  kingCrownSpire: OutlinedPart;
  kingCrownCap: OutlinedPart;
  kingCollar: OutlinedPart;
  knightBase: OutlinedPart;
  knightHead: OutlinedPart;
  knightMane: OutlinedPart;
  knightEar: OutlinedPart;
  knightCollar: OutlinedPart;
  knightSnout: OutlinedPart;
  contactShadow: THREE.CircleGeometry;
  dispose: () => void;
}

function buildLathe(pts: [number, number][], segments = 24): THREE.LatheGeometry {
  const vectors = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vectors, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a watertight inverted-hull outline geometry by averaging normals at shared
 * vertex positions so sharp box/bevel corners expand uniformly with zero cracks.
 */
function createSmoothOutlineGeometry(
  source: THREE.BufferGeometry,
  thickness: number,
): THREE.BufferGeometry {
  const geo = source.clone();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;

  const smoothNormals = new Map<string, THREE.Vector3>();
  const keyFor = (i: number): string =>
    `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;

  for (let i = 0; i < pos.count; i++) {
    const key = keyFor(i);
    let acc = smoothNormals.get(key);
    if (!acc) {
      acc = new THREE.Vector3();
      smoothNormals.set(key, acc);
    }
    acc.x += norm.getX(i);
    acc.y += norm.getY(i);
    acc.z += norm.getZ(i);
  }

  for (const vec of smoothNormals.values()) {
    if (vec.lengthSq() > 1e-8) {
      vec.normalize();
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const n = smoothNormals.get(keyFor(i))!;
    pos.setXYZ(
      i,
      pos.getX(i) + n.x * thickness,
      pos.getY(i) + n.y * thickness,
      pos.getZ(i) + n.z * thickness,
    );
  }
  pos.needsUpdate = true;
  return geo;
}

function makePart(
  geo: THREE.BufferGeometry,
  outlineThickness = 0.017,
  edgeThreshold?: number,
): OutlinedPart {
  return {
    geo,
    outline: createSmoothOutlineGeometry(geo, outlineThickness),
    edge: edgeThreshold !== undefined ? new THREE.EdgesGeometry(geo, edgeThreshold) : undefined,
  };
}

/** Create a luxury chamfered/beveled square block centered at (0,0,0) */
function createBeveledSquareBlock(size: number, height: number, bevel = 0.025): THREE.ExtrudeGeometry {
  const inner = Math.max(0.02, size * 0.5 - bevel);
  const s = new THREE.Shape();
  s.moveTo(-inner, -inner);
  s.lineTo(inner, -inner);
  s.lineTo(inner, inner);
  s.lineTo(-inner, inner);
  s.closePath();

  const depth = Math.max(0.02, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/** Create a faceted beveled bishop head profile (square/architectural miter with diagonal silhouette) */
function createSquareBishopHeadGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.105, 0.0);
  s.lineTo(0.105, 0.0);
  s.lineTo(0.155, 0.12);
  s.lineTo(0.125, 0.25);
  s.lineTo(0.055, 0.34);
  s.lineTo(-0.055, 0.34);
  s.lineTo(-0.125, 0.25);
  s.lineTo(-0.155, 0.12);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.21,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/** Create a scalloped pointed arch leaf for the royal King crown (no cross) */
function createCrownArchGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.068, 0);
  s.lineTo(0.068, 0);
  s.quadraticCurveTo(0.085, 0.11, 0.0, 0.23);
  s.quadraticCurveTo(-0.085, 0.11, -0.068, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function createPieceMaterials(): PieceMaterialSet {
  // Unlit flat-clean materials (zero dynamic lighting, zero glare)
  const whiteBody = new THREE.MeshBasicMaterial({
    color: 0xf4efe6,
  });

  const whiteAccent = new THREE.MeshBasicMaterial({
    color: 0xd4a442,
  });

  // Crisp dark charcoal rim/list around White pieces
  const whiteOutline = new THREE.MeshBasicMaterial({
    color: 0x16191f,
    side: THREE.BackSide,
  });

  const whiteEdgeLine = new THREE.LineBasicMaterial({
    color: 0x1d2129,
    transparent: true,
    opacity: 0.88,
  });

  const blackBody = new THREE.MeshBasicMaterial({
    color: 0x242933,
  });

  const blackAccent = new THREE.MeshBasicMaterial({
    color: 0xc99f4c,
  });

  // Warm light rim/list around Black pieces (shown ONLY when standing on dark squares)
  const blackOutline = new THREE.MeshBasicMaterial({
    color: 0xe6dcc8,
    side: THREE.BackSide,
  });

  const blackEdgeLine = new THREE.LineBasicMaterial({
    color: 0xd8ceba,
    transparent: true,
    opacity: 0.85,
  });

  const feltWhite = new THREE.MeshBasicMaterial({
    color: 0x29523c,
  });

  const feltBlack = new THREE.MeshBasicMaterial({
    color: 0x5b282d,
  });

  const all = [
    whiteBody,
    whiteAccent,
    whiteOutline,
    whiteEdgeLine,
    blackBody,
    blackAccent,
    blackOutline,
    blackEdgeLine,
    feltWhite,
    feltBlack,
  ];
  return {
    whiteBody,
    whiteAccent,
    whiteOutline,
    whiteEdgeLine,
    blackBody,
    blackAccent,
    blackOutline,
    blackEdgeLine,
    feltWhite,
    feltBlack,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}

function createKnightHeadGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Iconic side profile of a Staunton Knight facing +X
  s.moveTo(-0.18, 0.0);
  s.quadraticCurveTo(-0.22, 0.16, -0.18, 0.34);
  s.quadraticCurveTo(-0.14, 0.48, -0.02, 0.56); // crown curve
  s.lineTo(0.06, 0.57);
  // Forehead down to nose
  s.quadraticCurveTo(0.18, 0.50, 0.27, 0.36);
  // Muzzle / nostrils
  s.quadraticCurveTo(0.28, 0.31, 0.22, 0.29);
  s.lineTo(0.17, 0.31);
  // Lower jaw & throat curve
  s.quadraticCurveTo(0.12, 0.27, 0.06, 0.26);
  s.quadraticCurveTo(0.11, 0.15, 0.18, 0.0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.038,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.center();
  // Rotate so horse faces -Z (White default forward toward rank 8)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createKnightManeGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.20, 0.02);
  s.lineTo(-0.24, 0.16);
  s.lineTo(-0.21, 0.24);
  s.lineTo(-0.25, 0.32);
  s.lineTo(-0.19, 0.42);
  s.lineTo(-0.20, 0.49);
  s.lineTo(-0.08, 0.56);
  s.lineTo(-0.06, 0.46);
  s.quadraticCurveTo(-0.14, 0.28, -0.11, 0.02);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createPieceGeometryBank(): PieceGeometryBank {
  const feltPad = new THREE.CylinderGeometry(0.30, 0.31, 0.035, 24);
  feltPad.translate(0, 0.0175, 0);

  // Pawn: beveled SQUARE head seated on brass square collar
  const pawnBody = makePart(buildLathe([
    [0.0, 0.03],
    [0.29, 0.03],
    [0.30, 0.09],
    [0.24, 0.15],
    [0.20, 0.22],
    [0.14, 0.38],
    [0.105, 0.52],
    [0.14, 0.56],
    [0.0, 0.56],
  ], 24), 0.018, 28);
  const pawnHead = makePart(createBeveledSquareBlock(0.27, 0.26, 0.028), 0.016, 26);
  const pawnCollar = makePart(new THREE.BoxGeometry(0.26, 0.042, 0.26), 0.012, 20);

  // Rook (Benteng): square fortress parapet cap with crisp square corner merlons
  const rookBody = makePart(buildLathe([
    [0.0, 0.03],
    [0.33, 0.03],
    [0.34, 0.11],
    [0.26, 0.19],
    [0.22, 0.28],
    [0.185, 0.56],
    [0.175, 0.74],
    [0.0, 0.74],
  ], 24), 0.018, 28);
  const rookRing = makePart(new THREE.BoxGeometry(0.41, 0.048, 0.41), 0.012, 20);
  const rookCap = makePart(new THREE.BoxGeometry(0.45, 0.125, 0.45), 0.015, 20);
  const rookMerlon = makePart(new THREE.BoxGeometry(0.118, 0.13, 0.118), 0.012, 20);

  // Bishop (Luncur): sculpted beveled square/faceted miter with square finial block
  const bishopBody = makePart(buildLathe([
    [0.0, 0.03],
    [0.32, 0.03],
    [0.33, 0.11],
    [0.26, 0.18],
    [0.20, 0.27],
    [0.145, 0.52],
    [0.115, 0.70],
    [0.14, 0.74],
    [0.0, 0.74],
  ], 24), 0.018, 28);
  const bishopCollar = makePart(new THREE.BoxGeometry(0.30, 0.045, 0.30), 0.012, 20);
  const bishopMiter = makePart(createSquareBishopHeadGeometry(), 0.016, 24);
  const bishopFinial = makePart(new THREE.BoxGeometry(0.092, 0.092, 0.092), 0.011, 20);

  // Queen (Menteri): square stepped coronet platform + crisp square spires + diamond-square finial
  const queenBody = makePart(buildLathe([
    [0.0, 0.03],
    [0.35, 0.03],
    [0.36, 0.11],
    [0.28, 0.20],
    [0.23, 0.31],
    [0.165, 0.62],
    [0.13, 0.90],
    [0.17, 0.96],
    [0.0, 0.96],
  ], 26), 0.018, 28);
  const queenCollar = makePart(new THREE.BoxGeometry(0.36, 0.052, 0.36), 0.012, 20);
  const queenCap = makePart(new THREE.BoxGeometry(0.42, 0.15, 0.42), 0.015, 20);
  const queenCoronetPoint = makePart(new THREE.BoxGeometry(0.075, 0.145, 0.075), 0.01, 20);
  const queenFinial = makePart(new THREE.BoxGeometry(0.115, 0.115, 0.115), 0.011, 20);

  // King (Raja): pure royal crown (NO cross) with arched brass crown leaves + central bud spire
  const kingBody = makePart(buildLathe([
    [0.0, 0.03],
    [0.36, 0.03],
    [0.37, 0.12],
    [0.30, 0.21],
    [0.24, 0.33],
    [0.17, 0.68],
    [0.13, 0.92],
    [0.23, 0.97],
    [0.20, 1.02],
    [0.16, 1.05],
    [0.24, 1.24],
    [0.19, 1.32],
    [0.09, 1.35],
    [0.0, 1.35],
  ], 26), 0.018, 26);
  const kingCrownRim = makePart(new THREE.TorusGeometry(0.215, 0.025, 10, 26), 0.011);
  const kingCrownArch = makePart(createCrownArchGeometry(), 0.01, 30);
  const kingCrownCap = makePart(new THREE.CylinderGeometry(0.12, 0.175, 0.11, 8), 0.012, 22);
  const kingCrownSpire = makePart(new THREE.ConeGeometry(0.068, 0.18, 6), 0.01, 24);
  const kingCollar = makePart(new THREE.TorusGeometry(0.212, 0.024, 10, 26), 0.011);

  // Knight: sculpted horse head facing forward
  const knightBase = makePart(buildLathe([
    [0.0, 0.03],
    [0.33, 0.03],
    [0.34, 0.11],
    [0.27, 0.19],
    [0.23, 0.28],
    [0.19, 0.36],
    [0.0, 0.36],
  ], 24), 0.018, 28);
  const knightHead = makePart(createKnightHeadGeometry(), 0.016, 30);
  const knightMane = makePart(createKnightManeGeometry(), 0.012, 28);
  const knightEar = makePart(new THREE.ConeGeometry(0.045, 0.14, 8), 0.01, 28);
  const knightCollar = makePart(new THREE.TorusGeometry(0.215, 0.022, 10, 24), 0.011);
  const knightSnout = makePart(new THREE.BoxGeometry(0.11, 0.055, 0.09), 0.01, 20);

  const contactShadow = new THREE.CircleGeometry(0.39, 24);
  contactShadow.rotateX(-Math.PI / 2);

  const parts: OutlinedPart[] = [
    pawnBody, pawnHead, pawnCollar,
    rookBody, rookCap, rookMerlon, rookRing,
    bishopBody, bishopMiter, bishopFinial, bishopCollar,
    queenBody, queenCap, queenCoronetPoint, queenFinial, queenCollar,
    kingBody, kingCrownRim, kingCrownArch, kingCrownSpire, kingCrownCap, kingCollar,
    knightBase, knightHead, knightMane, knightEar, knightCollar, knightSnout,
  ];

  return {
    feltPad, pawnBody, pawnHead, pawnCollar,
    rookBody, rookCap, rookMerlon, rookRing,
    bishopBody, bishopMiter, bishopFinial, bishopCollar,
    queenBody, queenCap, queenCoronetPoint, queenFinial, queenCollar,
    kingBody, kingCrownRim, kingCrownArch, kingCrownSpire, kingCrownCap, kingCollar,
    knightBase, knightHead, knightMane, knightEar, knightCollar, knightSnout,
    contactShadow,
    dispose: () => {
      feltPad.dispose();
      contactShadow.dispose();
      for (const p of parts) {
        p.geo.dispose();
        p.outline.dispose();
        p.edge?.dispose();
      }
    },
  };
}

function createOutlinedPieceNode(
  part: OutlinedPart,
  mat: THREE.Material,
  color: Color,
  materials: PieceMaterialSet,
): THREE.Mesh {
  const mesh = new THREE.Mesh(part.geo, mat);
  if (color === 'w') {
    const hull = new THREE.Mesh(part.outline, materials.whiteOutline);
    mesh.add(hull);
    if (part.edge) {
      const lines = new THREE.LineSegments(part.edge, materials.whiteEdgeLine);
      mesh.add(lines);
    }
  } else {
    const hull = new THREE.Mesh(part.outline, materials.blackOutline);
    hull.visible = false;
    hull.userData.isBlackDarkSquareOutline = true;
    mesh.add(hull);
    if (part.edge) {
      const lines = new THREE.LineSegments(part.edge, materials.blackEdgeLine);
      lines.visible = false;
      lines.userData.isBlackDarkSquareOutline = true;
      mesh.add(lines);
    }
  }
  return mesh;
}

/** Toggle the light outline rim on Black pieces depending on whether they occupy a dark square. */
export function setBlackPieceOutlineVisible(group: THREE.Group, visible: boolean): void {
  group.traverse((obj) => {
    if (obj.userData.isBlackDarkSquareOutline) {
      obj.visible = visible;
    }
  });
}

/**
 * Assemble a composite multi-part 3D chess piece grounded flush at y = 0.
 * White pieces carry crisp dark silhouette outlines + structural crease lines.
 */
export function buildPieceMesh(
  type: PieceType,
  color: Color,
  bank: PieceGeometryBank,
  materials: PieceMaterialSet,
  contactShadowMap: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = color === 'w' ? materials.whiteBody : materials.blackBody;
  const accentMat = color === 'w' ? materials.whiteAccent : materials.blackAccent;
  const feltMat = color === 'w' ? materials.feltWhite : materials.feltBlack;

  // Grounding contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.34,
  });
  const shadowDisc = new THREE.Mesh(bank.contactShadow, shadowMat);
  shadowDisc.position.y = 0.008;
  shadowDisc.userData.isContactShadow = true;
  group.add(shadowDisc);

  // Felt baize base pad
  const padScale = type === 'p' ? 0.96 : type === 'k' ? 1.18 : type === 'q' ? 1.15 : 1.08;
  const pad = new THREE.Mesh(bank.feltPad, feltMat);
  pad.scale.set(padScale, 1, padScale);
  group.add(pad);

  const mk = (part: OutlinedPart, mat: THREE.Material) =>
    createOutlinedPieceNode(part, mat, color, materials);

  if (type === 'p') {
    // Pawn (Pion): beveled square head on brass square collar
    const body = mk(bank.pawnBody, bodyMat);
    const collar = mk(bank.pawnCollar, accentMat);
    collar.position.y = 0.56;
    const head = mk(bank.pawnHead, bodyMat);
    head.position.y = 0.71;
    group.add(body, collar, head);
  } else if (type === 'r') {
    // Rook (Benteng): square fortress parapet with 4 corner square merlons
    const body = mk(bank.rookBody, bodyMat);
    const ring = mk(bank.rookRing, accentMat);
    ring.position.y = 0.745;
    const cap = mk(bank.rookCap, bodyMat);
    cap.position.y = 0.83;
    group.add(body, ring, cap);
    const mOff = 0.168;
    const merlonCoords: [number, number][] = [
      [-mOff, -mOff], [mOff, -mOff],
      [-mOff, mOff], [mOff, mOff],
    ];
    for (const [mx, mz] of merlonCoords) {
      const m = mk(bank.rookMerlon, bodyMat);
      m.position.set(mx, 0.955, mz);
      group.add(m);
    }
    const keepTrim = mk(bank.rookRing, accentMat);
    keepTrim.scale.set(0.66, 0.5, 0.66);
    keepTrim.position.y = 0.902;
    group.add(keepTrim);
  } else if (type === 'b') {
    // Bishop (Luncur): beveled faceted square miter with diagonal brass band & square diamond finial
    const body = mk(bank.bishopBody, bodyMat);
    const collar = mk(bank.bishopCollar, accentMat);
    collar.position.y = 0.735;
    const miter = mk(bank.bishopMiter, bodyMat);
    miter.position.y = 0.935;
    const band = mk(bank.bishopCollar, accentMat);
    band.scale.set(0.95, 0.65, 0.85);
    band.position.y = 0.96;
    band.rotation.z = 0.42;
    const finial = mk(bank.bishopFinial, accentMat);
    finial.position.y = 1.15;
    finial.rotation.y = Math.PI / 4;
    group.add(body, collar, miter, band, finial);
  } else if (type === 'q') {
    // Queen (Menteri): square stepped coronet with 8 crisp square crown points & rotated square finial
    const body = mk(bank.queenBody, bodyMat);
    const collar = mk(bank.queenCollar, accentMat);
    collar.position.y = 0.945;
    const cap = mk(bank.queenCap, bodyMat);
    cap.position.y = 1.045;
    group.add(body, collar, cap);
    const qOff = 0.165;
    const pointCoords: [number, number][] = [
      [-qOff, -qOff], [0, -qOff], [qOff, -qOff],
      [-qOff, 0], [qOff, 0],
      [-qOff, qOff], [0, qOff], [qOff, qOff],
    ];
    for (const [qx, qz] of pointCoords) {
      const isCorner = qx !== 0 && qz !== 0;
      const pt = mk(bank.queenCoronetPoint, accentMat);
      pt.scale.set(isCorner ? 1.05 : 0.85, isCorner ? 1.18 : 0.92, isCorner ? 1.05 : 0.85);
      pt.position.set(qx, isCorner ? 1.19 : 1.17, qz);
      group.add(pt);
    }
    const finial = mk(bank.queenFinial, accentMat);
    finial.position.y = 1.245;
    finial.rotation.set(Math.PI / 4, Math.PI / 4, 0);
    group.add(finial);
  } else if (type === 'k') {
    // King (Raja): Pure royal crown (NO cross) with 6 sculpted brass crown arches + central spire bud
    const body = mk(bank.kingBody, bodyMat);
    const collar = mk(bank.kingCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.98;
    const crownRim = mk(bank.kingCrownRim, accentMat);
    crownRim.rotation.x = Math.PI / 2;
    crownRim.position.y = 1.255;
    group.add(body, collar, crownRim);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const arch = mk(bank.kingCrownArch, accentMat);
      arch.position.set(Math.sin(ang) * 0.215, 1.365, Math.cos(ang) * 0.215);
      arch.rotation.y = ang;
      arch.rotation.x = -0.18;
      group.add(arch);
    }

    const crownCap = mk(bank.kingCrownCap, bodyMat);
    crownCap.position.y = 1.365;
    const spire = mk(bank.kingCrownSpire, accentMat);
    spire.position.y = 1.495;
    group.add(crownCap, spire);
  } else {
    // Knight: sculpted horse head facing forward
    const base = mk(bank.knightBase, bodyMat);
    const collar = mk(bank.knightCollar, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.34;
    const headPivot = new THREE.Group();
    headPivot.position.y = 0.65;
    const head = mk(bank.knightHead, bodyMat);
    const mane = mk(bank.knightMane, accentMat);
    mane.position.set(0, -0.02, 0.09);
    const earL = mk(bank.knightEar, bodyMat);
    earL.position.set(-0.055, 0.31, 0.01);
    earL.rotation.x = 0.18;
    const earR = mk(bank.knightEar, bodyMat);
    earR.position.set(0.055, 0.31, 0.01);
    earR.rotation.x = 0.18;
    const snout = mk(bank.knightSnout, bodyMat);
    snout.position.set(0, 0.09, -0.22);
    snout.rotation.x = 0.55;
    headPivot.add(head, mane, earL, earR, snout);

    headPivot.rotation.y = color === 'w' ? 0 : Math.PI;
    group.add(base, collar, headPivot);
  }

  return group;
}
