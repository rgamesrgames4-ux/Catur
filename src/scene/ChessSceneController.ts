import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { findKingSquare, squareToRowCol } from '../game/chessEngine';
import { AppPhase, Color, GameState, Move, Piece, Square } from '../game/types';
import {
  buildPieceMesh,
  createPieceGeometryBank,
  createPieceMaterials,
  PieceGeometryBank,
  PieceMaterialSet,
  setBlackPieceOutlineVisible,
} from './pieceFactory';
import { createProceduralTextures, ProceduralTextureSet } from './textures';

export type CameraPreset = '3d' | 'top' | 'side';

export interface SceneCallbacks {
  onSquareClick: (square: Square) => void;
  onSquareHover?: (square: Square | null) => void;
  onUserInteract?: () => void;
}

interface PieceVisual {
  id: number;
  piece: Piece;
  group: THREE.Group;
  square: Square | null; // null if captured
  anim: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    elapsed: number;
    duration: number;
    arcHeight: number;
    isCaptureTumble: boolean;
    tumbleAxis: THREE.Vector3;
  } | null;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

const SQUARE_SIZE = 1.05;
const BOARD_SPAN = SQUARE_SIZE * 8;
const PARTICLE_COUNT = 64;

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _mouse = new THREE.Vector2();
const _quat = new THREE.Quaternion();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function squareToWorld(sq: Square, out: THREE.Vector3): THREE.Vector3 {
  const { row, col } = squareToRowCol(sq);
  const x = (col - 3.5) * SQUARE_SIZE;
  const z = (row - 3.5) * SQUARE_SIZE;
  return out.set(x, 0, z);
}

function isDarkSquare(sq: Square | null): boolean {
  if (sq === null) return false;
  const { row, col } = squareToRowCol(sq);
  return (row + col) % 2 === 1;
}

function getCapturedTrayPosition(
  color: Color,
  slotIndex: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  // White captured pieces rest on left tray (-X), Black captured pieces on right tray (+X)
  const side = color === 'w' ? -1 : 1;
  const colIdx = slotIndex % 2;
  const rowIdx = Math.floor(slotIndex / 2);
  const baseX = side * (BOARD_SPAN * 0.5 + 1.18 + (colIdx === 0 ? -0.34 : 0.34));
  const zStart = color === 'w' ? 2.85 : -2.85;
  const zStep = color === 'w' ? -0.78 : 0.78;
  return out.set(baseX, -0.14, zStart + rowIdx * zStep);
}

export class ChessSceneController {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private pieceBank: PieceGeometryBank;
  private pieceMaterials: PieceMaterialSet;
  private piecesGroup: THREE.Group;
  private highlightsGroup: THREE.Group;
  private hitPlanes: THREE.Mesh[] = [];
  private raycaster = new THREE.Raycaster();
  private resizeObserver: ResizeObserver;

  private pieceVisuals = new Map<number, PieceVisual>();
  private selectedSquare: Square | null = null;
  private legalTargets: Move[] = [];
  private lastMove: Move | null = null;
  private hintMove: Move | null = null;
  private hoveredSquare: Square | null = null;
  private checkSquare: Square | null = null;

  private phase: AppPhase = 'title';
  private playerColor: Color = 'w';
  private boardFlipped = false;
  private cameraPreset: CameraPreset = '3d';
  private targetCamPos = new THREE.Vector3(0, 7.6, 8.9);
  private targetCamLook = new THREE.Vector3(0, 0.0, 0.15);
  private cameraTransitionActive = false;
  private titleOrbitAngle = 0.52;

  // Shake trauma
  private shakeTrauma = 0;

  // Pooled particle system (zero GC)
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  // Shared highlight materials & geometries
  private hlMeshes: {
    selected: THREE.Mesh;
    hover: THREE.Mesh;
    lastFrom: THREE.Mesh;
    lastTo: THREE.Mesh;
    check: THREE.Mesh;
    hintFrom: THREE.Mesh;
    hintTo: THREE.Mesh;
    dotPool: THREE.Mesh[];
    ringPool: THREE.Mesh[];
  };
  private sharedDisposables: { dispose: () => void }[] = [];

  // Loop & scheduling
  private frameId = 0;
  private loopActive = false;
  private renderBusy = false;
  private renderDirty = false;
  private lastTimestamp = 0;
  private disposed = false;

  // Pointer click vs drag detection
  private pointerDownPos = { x: 0, y: 0 };
  private pointerIsDown = false;
  private lastHoverRaycastTime = 0;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup (follows software WebGL best practices)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'chess-canvas');
    this.container.appendChild(this.renderer.domElement);

    // Scene & flat clean backdrop matched seamlessly to horizon
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161a22);

    // Camera
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth);
    const height = Math.max(1, rect.height || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 80);
    this.camera.position.set(6.2, 6.2, 9.2);
    this.camera.lookAt(0, 0.1, 0);
    this.renderer.setSize(width, height, false);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 5.2;
    this.controls.maxDistance = 28.0;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.target.set(0, 0.1, 0);
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
      this.callbacks.onUserInteract?.();
    });
    this.controls.addEventListener('change', () => {
      if (!this.loopActive) this.requestRender();
    });

    // Textures & shared piece factories (unlit flat-clean materials)
    this.textures = createProceduralTextures(this.renderer);
    this.pieceBank = createPieceGeometryBank();
    this.pieceMaterials = createPieceMaterials();

    // Table, pedestal, inlaid board, coordinate strips, captured piece trays
    this.buildBoardEnvironment();

    // Layers for pieces & highlights
    this.highlightsGroup = new THREE.Group();
    this.scene.add(this.highlightsGroup);
    this.piecesGroup = new THREE.Group();
    this.scene.add(this.piecesGroup);

    this.hlMeshes = this.buildHighlightMeshes();

    // Pooled instanced particle system
    const pGeo = new THREE.OctahedronGeometry(0.055, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xe6c87d,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.sharedDisposables.push(pGeo, pMat);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Raycaster strictly targets layer 1 hit-planes
    this.raycaster.layers.set(1);

    // Events
    this.bindEvents();

    // ResizeObserver for container bounds
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.requestRender();
    this.startLoop();
  }

  private buildBoardEnvironment(): void {
    // 1. Expansive salon tabletop resting underneath board (unlit)
    const tableGeo = new THREE.CylinderGeometry(28, 28, 0.6, 48);
    const tableMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.textures.tableWoodMap,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.92;
    this.scene.add(table);
    this.sharedDisposables.push(tableGeo, tableMat);

    // Board grounding contact shadow on tabletop
    const boardShadowGeo = new THREE.PlaneGeometry(BOARD_SPAN + 3.8, BOARD_SPAN + 3.8);
    boardShadowGeo.rotateX(-Math.PI / 2);
    const boardShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const boardShadow = new THREE.Mesh(boardShadowGeo, boardShadowMat);
    boardShadow.position.y = -0.605;
    this.scene.add(boardShadow);
    this.sharedDisposables.push(boardShadowGeo, boardShadowMat);

    // 2. Stepped mahogany pedestal base (unlit with crisp edge lines)
    const frameMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.textures.frameWoodMap,
    });
    const brassMat = new THREE.MeshBasicMaterial({
      color: 0xd4af63,
    });
    const trimLineMat = new THREE.LineBasicMaterial({
      color: 0x120d0a,
      transparent: true,
      opacity: 0.72,
    });
    this.sharedDisposables.push(frameMat, brassMat, trimLineMat);

    const frameOuter = BOARD_SPAN + 1.35;
    const plinthGeo = new THREE.BoxGeometry(frameOuter + 0.38, 0.24, frameOuter + 0.38);
    const plinthEdge = new THREE.EdgesGeometry(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, frameMat);
    plinth.add(new THREE.LineSegments(plinthEdge, trimLineMat));
    plinth.position.y = -0.49;
    this.scene.add(plinth);
    this.sharedDisposables.push(plinthGeo, plinthEdge);

    const mainFrameGeo = new THREE.BoxGeometry(frameOuter, 0.36, frameOuter);
    const mainFrameEdge = new THREE.EdgesGeometry(mainFrameGeo);
    const mainFrame = new THREE.Mesh(mainFrameGeo, frameMat);
    mainFrame.add(new THREE.LineSegments(mainFrameEdge, trimLineMat));
    mainFrame.position.y = -0.20;
    this.scene.add(mainFrame);
    this.sharedDisposables.push(mainFrameGeo, mainFrameEdge);

    // Brass pinstripe inlay border framing the 64 squares
    const inlayThick = 0.055;
    const inlayH = 0.024;
    const inlaySpan = BOARD_SPAN + inlayThick * 2;
    const barGeoH = new THREE.BoxGeometry(inlaySpan, inlayH, inlayThick);
    const barGeoV = new THREE.BoxGeometry(inlayThick, inlayH, BOARD_SPAN);
    const barN = new THREE.Mesh(barGeoH, brassMat);
    barN.position.set(0, -0.008, -(BOARD_SPAN * 0.5 + inlayThick * 0.5));
    const barS = new THREE.Mesh(barGeoH, brassMat);
    barS.position.set(0, -0.008, BOARD_SPAN * 0.5 + inlayThick * 0.5);
    const barW = new THREE.Mesh(barGeoV, brassMat);
    barW.position.set(-(BOARD_SPAN * 0.5 + inlayThick * 0.5), -0.008, 0);
    const barE = new THREE.Mesh(barGeoV, brassMat);
    barE.position.set(BOARD_SPAN * 0.5 + inlayThick * 0.5, -0.008, 0);
    this.scene.add(barN, barS, barW, barE);
    this.sharedDisposables.push(barGeoH, barGeoV);

    // Brass corner brackets with subtle dark edge lines
    const cornerGeo = new THREE.BoxGeometry(0.46, 0.41, 0.46);
    const cornerEdge = new THREE.EdgesGeometry(cornerGeo);
    const cOff = frameOuter * 0.5 - 0.19;
    const corners: [number, number][] = [
      [-cOff, -cOff], [cOff, -cOff], [-cOff, cOff], [cOff, cOff],
    ];
    for (const [cx, cz] of corners) {
      const corner = new THREE.Mesh(cornerGeo, brassMat);
      corner.add(new THREE.LineSegments(cornerEdge, trimLineMat));
      corner.position.set(cx, -0.20, cz);
      this.scene.add(corner);
    }
    this.sharedDisposables.push(cornerGeo, cornerEdge);

    // 3. 64 inlaid wooden tiles (unlit with crisp subtle seam)
    const tileGeo = new THREE.BoxGeometry(SQUARE_SIZE * 0.992, 0.14, SQUARE_SIZE * 0.992);
    const lightMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.textures.lightSquareMap,
    });
    const darkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.textures.darkSquareMap,
    });
    const hitGeo = new THREE.PlaneGeometry(SQUARE_SIZE, SQUARE_SIZE);
    hitGeo.rotateX(-Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedDisposables.push(tileGeo, lightMat, darkMat, hitGeo, hitMat);

    const posVec = new THREE.Vector3();
    for (let sq = 0; sq < 64; sq++) {
      const { row, col } = squareToRowCol(sq);
      const isLight = (row + col) % 2 === 0;
      squareToWorld(sq, posVec);

      const tile = new THREE.Mesh(tileGeo, isLight ? lightMat : darkMat);
      tile.position.set(posVec.x, -0.07, posVec.z);
      this.scene.add(tile);

      // Dedicated simplified raycast hit-plane on layer 1
      const hitPlane = new THREE.Mesh(hitGeo, hitMat);
      hitPlane.position.set(posVec.x, 0.01, posVec.z);
      hitPlane.layers.set(1);
      hitPlane.userData.square = sq;
      this.scene.add(hitPlane);
      this.hitPlanes.push(hitPlane);
    }

    // 4. Engraved brass coordinate strips on border frame
    const stripGeo = new THREE.PlaneGeometry(BOARD_SPAN, 0.50);
    stripGeo.rotateX(-Math.PI / 2);
    this.sharedDisposables.push(stripGeo);

    const makeStrip = (tex: THREE.CanvasTexture, x: number, z: number, rotY: number) => {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.sharedDisposables.push(mat);
      const mesh = new THREE.Mesh(stripGeo, mat);
      mesh.position.set(x, -0.012, z);
      mesh.rotation.y = rotY;
      this.scene.add(mesh);
    };

    const stripOff = BOARD_SPAN * 0.5 + 0.36;
    makeStrip(this.textures.coordStripMaps.bottom, 0, stripOff, 0);
    makeStrip(this.textures.coordStripMaps.top, 0, -stripOff, 0);
    makeStrip(this.textures.coordStripMaps.left, -stripOff, 0, Math.PI / 2);
    makeStrip(this.textures.coordStripMaps.right, stripOff, 0, -Math.PI / 2);

    // 5. Flanking wooden captured-piece trays with baize lining (unlit)
    const trayBaizeMat = new THREE.MeshBasicMaterial({
      color: 0x223b2e,
    });
    const trayGeo = new THREE.BoxGeometry(1.62, 0.24, 6.8);
    const trayEdge = new THREE.EdgesGeometry(trayGeo);
    const trayPadGeo = new THREE.BoxGeometry(1.38, 0.04, 6.5);
    this.sharedDisposables.push(trayBaizeMat, trayGeo, trayEdge, trayPadGeo);

    for (const side of [-1, 1]) {
      const tx = side * (BOARD_SPAN * 0.5 + 1.18);
      const tray = new THREE.Mesh(trayGeo, frameMat);
      tray.add(new THREE.LineSegments(trayEdge, trimLineMat));
      tray.position.set(tx, -0.28, 0);
      this.scene.add(tray);

      const baize = new THREE.Mesh(trayPadGeo, trayBaizeMat);
      baize.position.set(tx, -0.155, 0);
      this.scene.add(baize);

      // Subtle brass trim rail along outer edge
      const railGeo = new THREE.BoxGeometry(0.05, 0.05, 6.82);
      const rail = new THREE.Mesh(railGeo, brassMat);
      rail.position.set(tx + side * 0.80, -0.145, 0);
      this.scene.add(rail);
      this.sharedDisposables.push(railGeo);
    }
  }

  private buildHighlightMeshes() {
    const planeGeo = new THREE.PlaneGeometry(SQUARE_SIZE * 0.96, SQUARE_SIZE * 0.96);
    planeGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.RingGeometry(SQUARE_SIZE * 0.36, SQUARE_SIZE * 0.445, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const dotGeo = new THREE.CircleGeometry(SQUARE_SIZE * 0.145, 24);
    dotGeo.rotateX(-Math.PI / 2);
    const outlineGeo = new THREE.RingGeometry(SQUARE_SIZE * 0.42, SQUARE_SIZE * 0.475, 4);
    outlineGeo.rotateX(-Math.PI / 2);
    outlineGeo.rotateY(Math.PI / 4);

    const makeMat = (color: number, opacity: number) => {
      const m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.sharedDisposables.push(m);
      return m;
    };

    const selected = new THREE.Mesh(ringGeo, makeMat(0xe8c468, 0.92));
    const hover = new THREE.Mesh(planeGeo, makeMat(0xf0dca2, 0.2));
    const lastFrom = new THREE.Mesh(planeGeo, makeMat(0xc99f4c, 0.26));
    const lastTo = new THREE.Mesh(planeGeo, makeMat(0xdcb45c, 0.36));
    const check = new THREE.Mesh(planeGeo, makeMat(0xd64545, 0.56));
    const hintFrom = new THREE.Mesh(ringGeo, makeMat(0x52c4a0, 0.9));
    const hintTo = new THREE.Mesh(ringGeo, makeMat(0x52c4a0, 0.95));

    const singles = [selected, hover, lastFrom, lastTo, check, hintFrom, hintTo];
    for (const s of singles) {
      s.visible = false;
      s.position.y = 0.015;
      this.highlightsGroup.add(s);
    }

    // Pools for legal destination dots & capture rings
    const dotMat = makeMat(0xe8c468, 0.72);
    const capRingMat = makeMat(0xe06b52, 0.88);
    const dotPool: THREE.Mesh[] = [];
    const ringPool: THREE.Mesh[] = [];
    for (let i = 0; i < 32; i++) {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.visible = false;
      d.position.y = 0.018;
      this.highlightsGroup.add(d);
      dotPool.push(d);

      const r = new THREE.Mesh(ringGeo, capRingMat);
      r.visible = false;
      r.position.y = 0.018;
      this.highlightsGroup.add(r);
      ringPool.push(r);
    }

    this.sharedDisposables.push(planeGeo, ringGeo, dotGeo, outlineGeo);

    return { selected, hover, lastFrom, lastTo, check, hintFrom, hintTo, dotPool, ringPool };
  }

  public setPhase(phase: AppPhase): void {
    const prev = this.phase;
    this.phase = phase;
    if (prev === 'title' && phase === 'playing') {
      this.applyCameraPreset(this.cameraPreset, false);
    }
    this.refreshHighlights();
    this.requestRender();
  }

  public setPlayerSide(color: Color, flipToPlayer = true): void {
    this.playerColor = color;
    if (flipToPlayer) {
      this.boardFlipped = color === 'b';
      if (this.phase === 'playing') {
        this.applyCameraPreset(this.cameraPreset, false);
      }
    }
  }

  public flipBoard(): void {
    this.boardFlipped = !this.boardFlipped;
    this.applyCameraPreset(this.cameraPreset, false);
  }

  public setCameraPreset(preset: CameraPreset, instant = false): void {
    this.cameraPreset = preset;
    this.applyCameraPreset(preset, instant);
  }

  private applyCameraPreset(preset: CameraPreset, instant: boolean): void {
    const dirZ = this.boardFlipped ? -1 : 1;
    const aspect = this.camera.aspect || 1.6;
    // Pull back proportionally on narrow/portrait viewports so all 8 files stay visible
    const portraitScale = aspect < 1 ? Math.min(1.9, 1.05 / aspect) : 1.0;

    if (preset === 'top') {
      this.targetCamPos.set(0, 15.2 * portraitScale, 0.9 * dirZ);
      this.targetCamLook.set(0, 0, 0.6 * dirZ);
    } else if (preset === 'side') {
      this.targetCamPos.set(11.8 * dirZ * portraitScale, 5.8 * portraitScale, 6.4 * dirZ * portraitScale);
      this.targetCamLook.set(0, -0.25, 0.4 * dirZ);
    } else {
      // Shift look target slightly toward player rank so the entire 8x8 board sits cleanly ABOVE the bottom dock
      this.targetCamPos.set(0, 9.4 * portraitScale, 11.8 * dirZ * portraitScale);
      this.targetCamLook.set(0, -0.55, 1.05 * dirZ);
    }

    if (instant || this.isSoftwareGl) {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetCamLook);
      this.controls.update();
      this.cameraTransitionActive = false;
      this.requestRender();
    } else {
      this.cameraTransitionActive = true;
    }
  }

  public syncGameState(state: GameState, animatedMove?: Move | null): void {
    const seenIds = new Set<number>();

    // Sync active pieces on board
    for (let sq = 0; sq < 64; sq++) {
      const piece = state.board[sq];
      if (!piece) continue;
      seenIds.add(piece.id);

      let vis = this.pieceVisuals.get(piece.id);
      if (!vis) {
        const group = buildPieceMesh(
          piece.type,
          piece.color,
          this.pieceBank,
          this.pieceMaterials,
          this.textures.contactShadowMap,
        );
        if (piece.color === 'b') {
          setBlackPieceOutlineVisible(group, isDarkSquare(sq));
        }
        squareToWorld(sq, group.position);
        this.piecesGroup.add(group);
        vis = { id: piece.id, piece: { ...piece }, group, square: sq, anim: null };
        this.pieceVisuals.set(piece.id, vis);
      } else {
        // Handle pawn promotion mesh replacement
        if (vis.piece.type !== piece.type) {
          const oldPos = vis.group.position.clone();
          this.piecesGroup.remove(vis.group);
          const nextGroup = buildPieceMesh(
            piece.type,
            piece.color,
            this.pieceBank,
            this.pieceMaterials,
            this.textures.contactShadowMap,
          );
          if (piece.color === 'b') {
            setBlackPieceOutlineVisible(nextGroup, isDarkSquare(sq));
          }
          nextGroup.position.copy(oldPos);
          this.piecesGroup.add(nextGroup);
          vis.group = nextGroup;
          vis.piece = { ...piece };
          squareToWorld(sq, _vec3B);
          this.spawnBurst(_vec3B.x, 0.9, _vec3B.z, 18, 0xf2d179);
        }

        const prevSq = vis.square;
        if (prevSq !== sq) {
          const startPos = vis.group.position.clone();
          const endPos = squareToWorld(sq, new THREE.Vector3());
          vis.square = sq;
          vis.group.rotation.set(0, 0, 0);
          vis.group.scale.setScalar(1);
          if (piece.color === 'b') {
            setBlackPieceOutlineVisible(vis.group, isDarkSquare(sq));
          }
          // Re-enable contact shadow disc if piece returned from captured tray (undo)
          vis.group.traverse((obj) => {
            if (obj.userData.isContactShadow) obj.visible = true;
          });

          if (animatedMove && !this.isSoftwareGl) {
            const isKnight = piece.type === 'n';
            vis.anim = {
              startPos,
              endPos,
              elapsed: 0,
              duration: isKnight ? 0.34 : 0.28,
              arcHeight: isKnight ? 1.45 : animatedMove.isCastle ? 0.45 : 0.65,
              isCaptureTumble: false,
              tumbleAxis: new THREE.Vector3(1, 0, 0),
            };
          } else {
            vis.group.position.copy(endPos);
            vis.anim = null;
          }
        }
      }
    }

    // Sync captured pieces into flanking wooden trays
    const placeCaptured = (list: Piece[], color: Color) => {
      list.forEach((p, idx) => {
        seenIds.add(p.id);
        let vis = this.pieceVisuals.get(p.id);
        if (!vis) {
          const group = buildPieceMesh(
            p.type,
            p.color,
            this.pieceBank,
            this.pieceMaterials,
            this.textures.contactShadowMap,
          );
          getCapturedTrayPosition(color, idx, group.position);
          group.scale.setScalar(0.84);
          if (p.color === 'b') {
            setBlackPieceOutlineVisible(group, false);
          }
          group.traverse((obj) => {
            if (obj.userData.isContactShadow) obj.visible = false;
          });
          this.piecesGroup.add(group);
          vis = { id: p.id, piece: { ...p }, group, square: null, anim: null };
          this.pieceVisuals.set(p.id, vis);
        } else if (vis.square !== null) {
          if (p.color === 'b') {
            setBlackPieceOutlineVisible(vis.group, false);
          }
          const startPos = vis.group.position.clone();
          const endPos = getCapturedTrayPosition(color, idx, new THREE.Vector3());
          vis.square = null;
          vis.group.scale.setScalar(0.84);
          vis.group.traverse((obj) => {
            if (obj.userData.isContactShadow) obj.visible = false;
          });
          if (animatedMove && !this.isSoftwareGl) {
            this.spawnBurst(startPos.x, 0.55, startPos.z, 18, 0xe8c468);
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
            vis.anim = {
              startPos,
              endPos,
              elapsed: 0,
              duration: 0.42,
              arcHeight: 1.8,
              isCaptureTumble: true,
              tumbleAxis: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
            };
          } else {
            vis.group.position.copy(endPos);
            vis.group.rotation.set(0, 0, 0);
            vis.anim = null;
          }
        }
      });
    };

    placeCaptured(state.capturedWhite, 'w');
    placeCaptured(state.capturedBlack, 'b');

    // Clean up any removed piece visuals (e.g. full restart)
    for (const [id, vis] of this.pieceVisuals.entries()) {
      if (!seenIds.has(id)) {
        this.piecesGroup.remove(vis.group);
        this.pieceVisuals.delete(id);
      }
    }

    // Update highlight states
    this.lastMove = state.lastMove;
    this.checkSquare =
      state.status === 'check' || state.status === 'checkmate'
        ? findKingSquare(state.board, state.turn)
        : null;

    if (this.checkSquare !== null && this.checkSquare >= 0 && animatedMove && !this.isSoftwareGl) {
      squareToWorld(this.checkSquare, _vec3B);
      this.spawnBurst(_vec3B.x, 1.0, _vec3B.z, 14, 0xd64545);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (state.status === 'checkmate' ? 0.55 : 0.25));
    }

    this.refreshHighlights();
    this.requestRender();
  }

  public setSelection(selected: Square | null, legalMoves: Move[]): void {
    this.selectedSquare = selected;
    this.legalTargets = legalMoves;
    this.refreshHighlights();
    this.requestRender();
  }

  public setHintMove(hint: Move | null): void {
    this.hintMove = hint;
    this.refreshHighlights();
    this.requestRender();
  }

  private refreshHighlights(): void {
    const show = this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover';
    const { selected, hover, lastFrom, lastTo, check, hintFrom, hintTo, dotPool, ringPool } = this.hlMeshes;

    const place = (mesh: THREE.Mesh, sq: Square | null) => {
      if (!show || sq === null || sq < 0) {
        mesh.visible = false;
        return;
      }
      squareToWorld(sq, _vec3A);
      mesh.position.set(_vec3A.x, mesh.position.y, _vec3A.z);
      mesh.visible = true;
    };

    place(selected, this.selectedSquare);
    place(hover, this.phase === 'playing' ? this.hoveredSquare : null);
    place(lastFrom, this.lastMove ? this.lastMove.from : null);
    place(lastTo, this.lastMove ? this.lastMove.to : null);
    place(check, this.checkSquare);
    place(hintFrom, this.hintMove ? this.hintMove.from : null);
    place(hintTo, this.hintMove ? this.hintMove.to : null);

    let dotIdx = 0;
    let ringIdx = 0;
    if (show && this.phase === 'playing') {
      const seenTo = new Set<number>();
      for (const m of this.legalTargets) {
        if (seenTo.has(m.to)) continue;
        seenTo.add(m.to);
        squareToWorld(m.to, _vec3A);
        if (m.captured) {
          if (ringIdx < ringPool.length) {
            const r = ringPool[ringIdx++];
            r.position.set(_vec3A.x, r.position.y, _vec3A.z);
            r.visible = true;
          }
        } else if (dotIdx < dotPool.length) {
          const d = dotPool[dotIdx++];
          d.position.set(_vec3A.x, d.position.y, _vec3A.z);
          d.visible = true;
        }
      }
    }
    for (let i = dotIdx; i < dotPool.length; i++) dotPool[i].visible = false;
    for (let i = ringIdx; i < ringPool.length; i++) ringPool[i].visible = false;
  }

  private spawnBurst(x: number, y: number, z: number, count: number, colorHex: number): void {
    const mat = this.particleMesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      p.active = true;
      p.pos.set(x, y, z);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 2.2;
      p.vel.set(Math.cos(ang) * spd, 2.2 + Math.random() * 2.2, Math.sin(ang) * spd);
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.25;
      p.scale = 0.8 + Math.random() * 0.7;
    }
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerIsDown = true;
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.pointerIsDown) return;
      this.pointerIsDown = false;
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Dragged to orbit camera, not a square click
      if (this.phase !== 'playing') return;

      const sq = this.pickSquare(e.clientX, e.clientY);
      if (sq !== null) {
        this.callbacks.onSquareClick(sq);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.phase !== 'playing') {
        if (this.hoveredSquare !== null) {
          this.hoveredSquare = null;
          this.refreshHighlights();
        }
        return;
      }
      const now = performance.now();
      if (now - this.lastHoverRaycastTime < 45) return;
      this.lastHoverRaycastTime = now;

      const sq = this.pickSquare(e.clientX, e.clientY);
      if (sq !== this.hoveredSquare) {
        this.hoveredSquare = sq;
        this.renderer.domElement.style.cursor = sq !== null ? 'pointer' : 'grab';
        this.refreshHighlights();
        this.callbacks.onSquareHover?.(sq);
        this.requestRender();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };

    const onContextRestored = () => {
      this.startLoop();
    };

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('webglcontextlost', onContextLost);
    el.addEventListener('webglcontextrestored', onContextRestored);

    this.sharedDisposables.push({
      dispose: () => {
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointerup', onPointerUp);
        el.removeEventListener('pointermove', onPointerMove);
        el.removeEventListener('webglcontextlost', onContextLost);
        el.removeEventListener('webglcontextrestored', onContextRestored);
      },
    });
  }

  private pickSquare(clientX: number, clientY: number): Square | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitPlanes, false);
    if (hits.length === 0) return null;
    const sq = hits[0].object.userData.square;
    return typeof sq === 'number' ? sq : null;
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.phase === 'playing') {
      this.applyCameraPreset(this.cameraPreset, true);
    }
    this.requestRender();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 100);
    }
  }

  private requestRender(): void {
    if (this.disposed || this.loopActive) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty) this.requestRender();
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  private startLoop(): void {
    if (this.loopActive || this.disposed) return;
    this.loopActive = true;
    this.lastTimestamp = performance.now();

    const tick = (now?: number) => {
      if (this.disposed || !this.loopActive) return;
      const cur = typeof now === 'number' ? now : performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (cur - this.lastTimestamp) / 1000));
      this.lastTimestamp = cur;

      this.updateAnimations(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(() => tick());
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = requestAnimationFrame(() => tick());
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stopLoop(): void {
    this.loopActive = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private updateAnimations(dt: number): void {
    // 1. Live world gentle showcase orbit while on title screen (frames board in upper-center calm zone)
    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const aspect = this.camera.aspect || 1.6;
      const portraitScale = aspect < 1 ? Math.min(1.65, 1.02 / aspect) : 1.0;
      const radius = 12.6 * portraitScale;
      this.camera.position.set(
        Math.sin(this.titleOrbitAngle) * radius,
        6.9 * portraitScale + Math.sin(this.titleOrbitAngle * 0.7) * 0.35,
        Math.cos(this.titleOrbitAngle) * radius,
      );
      this.camera.lookAt(0, -1.1, 0);
      this.controls.target.set(0, -1.1, 0);
    } else {
      // Smooth damped camera preset transitions
      if (this.cameraTransitionActive) {
        const lambda = 7.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, lambda, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, lambda, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, lambda, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.targetCamLook.x, lambda, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.targetCamLook.y, lambda, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.targetCamLook.z, lambda, dt);
        if (this.camera.position.distanceToSquared(this.targetCamPos) < 0.002) {
          this.camera.position.copy(this.targetCamPos);
          this.controls.target.copy(this.targetCamLook);
          this.cameraTransitionActive = false;
        }
      }
      this.controls.update();
    }

    // 2. Subtle camera shake trauma decay on heavy captures/check
    if (this.shakeTrauma > 0) {
      const shake = this.shakeTrauma * this.shakeTrauma * 0.09;
      this.camera.position.x += (Math.random() * 2 - 1) * shake;
      this.camera.position.y += (Math.random() * 2 - 1) * shake * 0.6;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    }

    // 3. Piece move/capture arc animations
    for (const vis of this.pieceVisuals.values()) {
      if (!vis.anim) continue;
      const a = vis.anim;
      a.elapsed += dt;
      const rawT = Math.min(1, a.elapsed / a.duration);
      const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      vis.group.position.lerpVectors(a.startPos, a.endPos, t);
      vis.group.position.y += Math.sin(rawT * Math.PI) * a.arcHeight;

      if (a.isCaptureTumble) {
        _quat.setFromAxisAngle(a.tumbleAxis, Math.sin(rawT * Math.PI) * 1.15);
        vis.group.quaternion.copy(_quat);
      }

      if (rawT >= 1) {
        vis.group.position.copy(a.endPos);
        vis.group.quaternion.identity();
        vis.anim = null;
      }
    }

    // 4. Pooled instanced particles
    let anyActive = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= 7.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.scale * (1 - p.life / p.maxLife);
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.life * 6, p.life * 8, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    for (const d of this.sharedDisposables) d.dispose();
    this.pieceBank.dispose();
    this.pieceMaterials.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
