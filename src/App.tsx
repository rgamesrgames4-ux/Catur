import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  Lightbulb,
  List,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { soundSynth } from './audio/soundSynth';
import { ChessPieceSvg, TitleLockup } from './components/ChessIcons';
import { DifficultySlider } from './components/DifficultySlider';
import { MoveExplanationCard } from './components/MoveExplanationCard';
import { PracticeSetupPanel } from './components/PracticeToolbar';
import { PromotionModal } from './components/PromotionModal';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { findBestMove, SearchResult } from './game/chessAI';
import { explainMove, MoveExplanation } from './game/moveExplainer';
import {
  createInitialGameState,
  generateLegalMovesFromBoard,
  getLegalMovesForSquare,
  getMaterialScore,
  isGameOver,
  makeMove,
  oppositeColor,
  squareToAlgebraic,
  undoMoves,
} from './game/chessEngine';
import {
  countPieces,
  createEmptyBoard,
  createPracticeGameState,
  createPracticeInitialBoard,
  createPracticeSnapshot,
  evaluatePracticeStatus,
  forceTurnForSide,
  getMaxPieceId,
  makePracticeMove,
  movePieceFreely,
  placePieceOnBoard,
  PracticeBoardSnapshot,
  PracticeBrush,
  PracticeSubMode,
  PracticeTool,
  removePieceFromBoard,
  resolvePracticeStartTurn,
} from './game/practiceEngine';
import {
  AppPhase,
  Color,
  DIFFICULTY_LEVELS,
  GameMode,
  GameState,
  getDifficultyByIndex,
  Move,
  PieceType,
  Square,
} from './game/types';
import { CameraPreset, ChessSceneController } from './scene/ChessSceneController';

const CAMERA_LABELS: Record<CameraPreset, string> = {
  '3d': '3D',
  top: 'Atas',
  side: 'Samping',
};

const CAMERA_ORDER: CameraPreset[] = ['3d', 'top', 'side'];

function toUciHistory(state: GameState): string[] {
  return state.history.map(
    (h) => `${squareToAlgebraic(h.move.from)}${squareToAlgebraic(h.move.to)}${h.move.promotion ?? ''}`,
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChessSceneController | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const aiReqIdRef = useRef(0);
  const aiTimeoutRef = useRef<number | null>(null);
  const gameStartMsRef = useRef<number>(Date.now());

  const [phase, setPhase] = useState<AppPhase>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      return 'playing';
    }
    return 'title';
  });
  const [gameMode, setGameMode] = useState<GameMode>(() => {
    if (typeof window !== 'undefined') {
      const m = new URLSearchParams(window.location.search).get('mode');
      if (m === 'tutorial') return 'tutorial';
      if (m === 'practice') return 'practice';
    }
    return 'classic';
  });
  const [difficultyIndex, setDifficultyIndex] = useState<number>(1); // Default: Medium
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('3d');
  const [matchDurationSec, setMatchDurationSec] = useState(0);
  const [activeExplanation, setActiveExplanation] = useState<MoveExplanation | null>(null);
  const [explanationCollapsed, setExplanationCollapsed] = useState(false);
  const [moveExplanations, setMoveExplanations] = useState<MoveExplanation[]>([]);

  // Practice (Latihan) custom board editor state
  const [practiceSubMode, setPracticeSubMode] = useState<PracticeSubMode>('setup');
  const [practiceTool, setPracticeTool] = useState<PracticeTool>('place');
  const [practiceBrush, setPracticeBrush] = useState<PracticeBrush>({ color: 'b', type: 'r' });
  const [practiceStartTurn, setPracticeStartTurn] = useState<Color>('w');
  const [practiceSnapshot, setPracticeSnapshot] = useState<PracticeBoardSnapshot | null>(null);
  const [practiceMoveFrom, setPracticeMoveFrom] = useState<Square | null>(null);
  const [practiceNotice, setPracticeNotice] = useState<string | null>(null);
  const nextPieceIdRef = useRef<number>(getMaxPieceId(gameState.board) + 1);

  // Refs for latest state inside Three.js / keyboard / worker listeners
  const phaseRef = useRef(phase);
  const gameModeRef = useRef(gameMode);
  const gameStateRef = useRef(gameState);
  const playerColorRef = useRef(playerColor);
  const difficultyRef = useRef(getDifficultyByIndex(difficultyIndex));
  const selectedRef = useRef(selectedSquare);
  const legalMovesRef = useRef(legalMoves);
  const aiThinkingRef = useRef(aiThinking);
  const pendingPromoRef = useRef(pendingPromo);
  const practiceSubModeRef = useRef(practiceSubMode);
  const practiceToolRef = useRef(practiceTool);
  const practiceBrushRef = useRef(practiceBrush);
  const practiceMoveFromRef = useRef(practiceMoveFrom);

  phaseRef.current = phase;
  gameModeRef.current = gameMode;
  gameStateRef.current = gameState;
  playerColorRef.current = playerColor;
  difficultyRef.current = getDifficultyByIndex(difficultyIndex);
  selectedRef.current = selectedSquare;
  legalMovesRef.current = legalMoves;
  aiThinkingRef.current = aiThinking;
  pendingPromoRef.current = pendingPromo;
  practiceSubModeRef.current = practiceSubMode;
  practiceToolRef.current = practiceTool;
  practiceBrushRef.current = practiceBrush;
  practiceMoveFromRef.current = practiceMoveFrom;

  const currentDifficulty = getDifficultyByIndex(difficultyIndex);
  const isTutorial = gameMode === 'tutorial';
  const isPractice = gameMode === 'practice';
  const totalPieceCount = useMemo(() => countPieces(gameState.board), [gameState.board]);
  const whitePieceCount = useMemo(() => countPieces(gameState.board, 'w'), [gameState.board]);
  const blackPieceCount = useMemo(() => countPieces(gameState.board, 'b'), [gameState.board]);

  // Mirror state attributes to <body> for clean accessibility & verification
  useEffect(() => {
    document.body.dataset.state = phase;
    document.body.dataset.mode = gameMode;
    document.body.dataset.practiceSub = gameMode === 'practice' ? practiceSubMode : '';
    document.body.dataset.pieceCount = String(totalPieceCount);
    document.body.dataset.difficulty = currentDifficulty.id;
    document.body.dataset.turn = gameState.turn;
    document.body.dataset.moveCount = String(gameState.history.length);
  }, [phase, gameMode, practiceSubMode, totalPieceCount, currentDifficulty.id, gameState.turn, gameState.history.length]);

  // Helper to cancel pending AI request
  const cancelAi = useCallback(() => {
    aiReqIdRef.current++;
    if (aiTimeoutRef.current !== null) {
      window.clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }
    setAiThinking(false);
  }, []);

  // Execute a move in React + 3D Scene + Audio
  const commitMove = useCallback(
    (from: Square, to: Square, promotion?: PieceType) => {
      const current = gameStateRef.current;
      const inPractice = gameModeRef.current === 'practice';
      const result = inPractice
        ? makePracticeMove(current, { from, to, promotion })
        : makeMove(current, { from, to, promotion });
      if (!result) return false;

      const { nextState, move, captured } = result;
      const moveKind = current.turn === playerColorRef.current ? 'player' : 'enemy';
      const explanation = explainMove(current, move, moveKind);
      setMoveExplanations((prev) => [...prev, explanation]);
      if (gameModeRef.current === 'tutorial') {
        if (moveKind === 'enemy') {
          setActiveExplanation(explanation);
          setExplanationCollapsed(false);
        } else {
          // Clear stale hint card after player finishes their own move
          setActiveExplanation((prev) => (prev?.kind === 'hint' ? null : prev));
        }
      } else {
        setActiveExplanation(null);
      }

      setGameState(nextState);
      setSelectedSquare(null);
      setLegalMoves([]);
      setPendingPromo(null);
      sceneRef.current?.setSelection(null, []);
      sceneRef.current?.setHintMove(null);
      sceneRef.current?.syncGameState(nextState, move);

      // Audio feedback matched to move weight
      if (move.promotion) {
        soundSynth.playPromote();
      } else if (move.isCastle) {
        soundSynth.playCastle();
      } else if (captured) {
        soundSynth.playCapture();
      } else {
        soundSynth.playMove();
      }

      if (inPractice) {
        if (nextState.status === 'check') {
          soundSynth.playCheck();
          setPracticeNotice('Skak!');
        } else if (nextState.status === 'checkmate') {
          if (nextState.winner === playerColorRef.current) {
            soundSynth.playVictory();
          } else {
            soundSynth.playDefeat();
          }
          setPracticeNotice('Skakmat! Tekan Ulang Posisi atau Atur Posisi.');
        } else {
          const nextMoves = generateLegalMovesFromBoard(
            nextState.board,
            nextState.turn,
            nextState.castling,
            nextState.enPassantSquare,
          );
          const aiColor = oppositeColor(playerColorRef.current);
          const aiMoves = generateLegalMovesFromBoard(
            nextState.board,
            aiColor,
            nextState.castling,
            nextState.enPassantSquare,
          );
          if (nextState.turn === playerColorRef.current && nextMoves.length === 0 && aiMoves.length > 0) {
            setPracticeNotice('AI sudah jalan · Tambah bidak Anda atau tekan AI Jalan.');
          } else if (nextState.turn === aiColor && aiMoves.length === 0) {
            setPracticeNotice('Bidak AI tidak punya langkah lagi.');
          } else {
            setPracticeNotice(null);
          }
        }
        return true;
      }

      if (nextState.status === 'check') {
        soundSynth.playCheck();
      } else if (isGameOver(nextState)) {
        const elapsedSec = Math.max(1, Math.round((Date.now() - gameStartMsRef.current) / 1000));
        setMatchDurationSec(elapsedSec);
        if (nextState.winner === playerColorRef.current) {
          soundSynth.playVictory();
        } else if (nextState.winner === null) {
          soundSynth.playDraw();
        } else {
          soundSynth.playDefeat();
        }
        // Brief beat so final move finishes visually before showing modal
        window.setTimeout(() => {
          if (isGameOver(gameStateRef.current) && gameModeRef.current !== 'practice') {
            setPhase('gameover');
            sceneRef.current?.setPhase('gameover');
          }
        }, 550);
      }

      return true;
    },
    [],
  );

  // Request AI move via Web Worker (or fallback)
  const triggerAiMove = useCallback(
    (state: GameState) => {
      if (phaseRef.current !== 'playing') return;
      if (gameModeRef.current === 'practice' && practiceSubModeRef.current !== 'play') return;
      if (gameModeRef.current !== 'practice' && isGameOver(state)) return;
      if (state.status === 'checkmate' || state.status === 'stalemate') return;
      if (state.turn === playerColorRef.current) return;

      const aiMoves = generateLegalMovesFromBoard(
        state.board,
        state.turn,
        state.castling,
        state.enPassantSquare,
      );
      if (aiMoves.length === 0) {
        setAiThinking(false);
        return;
      }

      const reqId = ++aiReqIdRef.current;
      setAiThinking(true);
      const diff = difficultyRef.current;

      const payload = {
        board: state.board,
        turn: state.turn,
        castling: state.castling,
        enPassantSquare: state.enPassantSquare,
        uciHistory: gameModeRef.current === 'practice' ? [] : toUciHistory(state),
        difficulty: gameModeRef.current === 'practice' ? { ...diff, useOpeningBook: false } : diff,
      };

      // Add a tiny natural thinking pause so Easy/Medium don't teleport instantaneously
      const minDelay = diff.index === 0 ? 340 : diff.index === 1 ? 380 : 280;
      const startTime = Date.now();

      const applyResult = (res: SearchResult) => {
        if (reqId !== aiReqIdRef.current || phaseRef.current !== 'playing') return;
        if (gameModeRef.current === 'practice' && practiceSubModeRef.current !== 'play') return;
        const waited = Date.now() - startTime;
        const remain = Math.max(0, minDelay - waited);
        aiTimeoutRef.current = window.setTimeout(() => {
          if (reqId !== aiReqIdRef.current || phaseRef.current !== 'playing') return;
          if (gameModeRef.current === 'practice' && practiceSubModeRef.current !== 'play') return;
          setAiThinking(false);
          if (res.move) {
            commitMove(res.move.from, res.move.to, res.move.promotion);
          }
        }, remain);
      };

      if (workerRef.current) {
        const handleMsg = (e: MessageEvent<{ requestId: number; result: SearchResult }>) => {
          if (e.data.requestId !== reqId) return;
          workerRef.current?.removeEventListener('message', handleMsg);
          applyResult(e.data.result);
        };
        workerRef.current.addEventListener('message', handleMsg);
        workerRef.current.postMessage({ requestId: reqId, payload });
      } else {
        aiTimeoutRef.current = window.setTimeout(() => {
          const res = findBestMove(payload);
          applyResult(res);
        }, 60);
      }
    },
    [commitMove],
  );

  // Trigger AI whenever it becomes AI's turn in 'playing' (and in Practice 'play' sub-mode)
  useEffect(() => {
    if (phase !== 'playing') return;
    if (gameMode === 'practice' && practiceSubMode !== 'play') return;
    if (gameMode !== 'practice' && isGameOver(gameState)) return;
    if (gameState.status === 'checkmate' || gameState.status === 'stalemate') return;
    if (gameState.turn !== playerColor) {
      triggerAiMove(gameState);
    }
  }, [phase, gameMode, practiceSubMode, gameState, playerColor, triggerAiMove]);

  // Square click handler shared with Three.js raycaster
  const handleSquareClick = useCallback(
    (sq: Square) => {
      if (phaseRef.current !== 'playing') return;
      if (pendingPromoRef.current) return;
      if (aiThinkingRef.current) return;

      soundSynth.unlock();

      // Free-setup board editing in Latihan (Practice) setup mode
      if (gameModeRef.current === 'practice' && practiceSubModeRef.current === 'setup') {
        const current = gameStateRef.current;
        const tool = practiceToolRef.current;
        if (tool === 'erase') {
          const nextBoard = removePieceFromBoard(current.board, sq);
          const nextState = createPracticeGameState(nextBoard, current.turn);
          setGameState(nextState);
          setPracticeMoveFrom(null);
          sceneRef.current?.setSelection(null, []);
          sceneRef.current?.syncGameState(nextState);
          soundSynth.playSelect();
          return;
        }
        if (tool === 'move') {
          const fromSq = practiceMoveFromRef.current;
          if (fromSq === null) {
            if (current.board[sq]) {
              setPracticeMoveFrom(sq);
              sceneRef.current?.setSelection(sq, []);
              soundSynth.playSelect();
            }
          } else if (fromSq === sq) {
            setPracticeMoveFrom(null);
            sceneRef.current?.setSelection(null, []);
          } else {
            const nextBoard = movePieceFreely(current.board, fromSq, sq);
            const nextState = createPracticeGameState(nextBoard, current.turn);
            setGameState(nextState);
            setPracticeMoveFrom(null);
            sceneRef.current?.setSelection(null, []);
            sceneRef.current?.syncGameState(nextState);
            soundSynth.playMove();
          }
          return;
        }
        // tool === 'place'
        const brush = practiceBrushRef.current;
        const placed = placePieceOnBoard(current.board, sq, brush.type, brush.color, nextPieceIdRef.current);
        nextPieceIdRef.current = placed.nextId;
        const nextState = createPracticeGameState(placed.board, current.turn);
        setGameState(nextState);
        setPracticeMoveFrom(null);
        sceneRef.current?.setSelection(sq, []);
        sceneRef.current?.syncGameState(nextState);
        soundSynth.playMove();
        return;
      }

      const state = gameStateRef.current;
      if (gameModeRef.current !== 'practice' && isGameOver(state)) return;
      if (state.status === 'checkmate' || state.status === 'stalemate') return;
      if (state.turn !== playerColorRef.current) return;

      const currentSel = selectedRef.current;
      const currentLegal = legalMovesRef.current;

      // If clicking a legal target for the selected piece -> move!
      if (currentSel !== null) {
        const matchingMoves = currentLegal.filter((m) => m.to === sq);
        if (matchingMoves.length > 0) {
          if (matchingMoves.some((m) => m.promotion)) {
            setPendingPromo({ from: currentSel, to: sq });
            return;
          }
          commitMove(currentSel, sq);
          return;
        }
      }

      // Clicking own piece selects it
      const clickedPiece = state.board[sq];
      if (clickedPiece && clickedPiece.color === playerColorRef.current) {
        if (currentSel === sq) {
          setSelectedSquare(null);
          setLegalMoves([]);
          sceneRef.current?.setSelection(null, []);
        } else {
          const moves = getLegalMovesForSquare(state, sq);
          setSelectedSquare(sq);
          setLegalMoves(moves);
          sceneRef.current?.setSelection(sq, moves);
          soundSynth.playSelect();
        }
      } else {
        setSelectedSquare(null);
        setLegalMoves([]);
        sceneRef.current?.setSelection(null, []);
      }
    },
    [commitMove],
  );

  // Initialize Three.js WebGL scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new ChessSceneController(container, {
      onSquareClick: (sq) => handleSquareClick(sq),
    });
    sceneRef.current = controller;
    controller.syncGameState(gameStateRef.current);
    controller.setPhase(phaseRef.current);

    // Initialize Web Worker for off-thread chess AI
    try {
      workerRef.current = new Worker(new URL('./game/aiWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      workerRef.current = null;
    }

    return () => {
      cancelAi();
      workerRef.current?.terminate();
      workerRef.current = null;
      controller.dispose();
      sceneRef.current = null;
    };
  }, [handleSquareClick, cancelAi]);

  // Actions
  const startNewGame = useCallback(
    (side: Color = playerColorRef.current, targetMode: GameMode = gameModeRef.current) => {
      soundSynth.unlock();
      cancelAi();
      const fresh = createInitialGameState();
      nextPieceIdRef.current = getMaxPieceId(fresh.board) + 1;
      gameStartMsRef.current = Date.now();
      setPlayerColor(side);
      setGameState(fresh);
      setSelectedSquare(null);
      setLegalMoves([]);
      setPendingPromo(null);
      setMatchDurationSec(0);
      setActiveExplanation(null);
      setExplanationCollapsed(false);
      setMoveExplanations([]);
      setPracticeSubMode('setup');
      setPracticeStartTurn(side);
      setPracticeMoveFrom(null);
      setPracticeNotice(null);
      setPracticeSnapshot(
        targetMode === 'practice' ? createPracticeSnapshot(fresh.board, side, side) : null,
      );
      setPhase('playing');
      sceneRef.current?.setSelection(null, []);
      sceneRef.current?.setHintMove(null);
      sceneRef.current?.setPlayerSide(side, true);
      sceneRef.current?.syncGameState(fresh);
      sceneRef.current?.setPhase('playing');
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [cancelAi],
  );

  // Practice-specific actions
  const handlePracticeClear = useCallback(() => {
    cancelAi();
    const emptyState = createPracticeGameState(createEmptyBoard(), practiceStartTurn);
    setGameState(emptyState);
    setPracticeMoveFrom(null);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPracticeNotice(null);
    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.syncGameState(emptyState);
    soundSynth.playSelect();
  }, [cancelAi, practiceStartTurn]);

  const handlePracticeResetStandard = useCallback(() => {
    cancelAi();
    const stdBoard = createPracticeInitialBoard();
    nextPieceIdRef.current = getMaxPieceId(stdBoard) + 1;
    const nextState = createPracticeGameState(stdBoard, practiceStartTurn);
    setGameState(nextState);
    setPracticeMoveFrom(null);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPracticeNotice(null);
    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.syncGameState(nextState);
    soundSynth.playSelect();
  }, [cancelAi, practiceStartTurn]);

  const handlePracticePlayerColor = useCallback((side: Color) => {
    setPlayerColor(side);
    setPracticeStartTurn(side);
    sceneRef.current?.setPlayerSide(side, true);
    soundSynth.playSelect();
  }, []);

  const handlePracticeStartTurn = useCallback((turn: Color) => {
    setPracticeStartTurn(turn);
    setGameState((prev) => createPracticeGameState(prev.board, turn));
    soundSynth.playSelect();
  }, []);

  const handleStartPractice = useCallback(() => {
    const current = gameStateRef.current;
    if (countPieces(current.board) === 0) return;
    soundSynth.unlock();
    cancelAi();
    const side = playerColorRef.current;
    const aiColor = oppositeColor(side);
    const snap = createPracticeSnapshot(current.board, practiceStartTurn, side);
    setPracticeSnapshot(snap);

    const resolvedTurn = resolvePracticeStartTurn(current.board, practiceStartTurn, side);
    const nextState = createPracticeGameState(current.board, resolvedTurn);

    setGameState(nextState);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPracticeMoveFrom(null);
    setPendingPromo(null);
    setPracticeSubMode('play');
    if (resolvedTurn === aiColor && countPieces(current.board, side) === 0) {
      setPracticeNotice('Bidak Anda kosong — AI langsung jalan.');
    } else if (nextState.status === 'checkmate') {
      setPracticeNotice('Posisi ini sudah skakmat. Ubah posisi di Atur Posisi.');
    } else {
      setPracticeNotice(null);
    }

    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.setHintMove(null);
    sceneRef.current?.setPlayerSide(side, true);
    sceneRef.current?.syncGameState(nextState);
    soundSynth.playSelect();
  }, [cancelAi, practiceStartTurn]);

  const handleEnterPracticeSetup = useCallback(() => {
    cancelAi();
    const current = gameStateRef.current;
    const editState = createPracticeGameState(current.board, practiceStartTurn);
    nextPieceIdRef.current = getMaxPieceId(editState.board) + 1;
    setGameState(editState);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPracticeMoveFrom(null);
    setPendingPromo(null);
    setPracticeNotice(null);
    setPracticeSubMode('setup');
    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.setHintMove(null);
    sceneRef.current?.syncGameState(editState);
    soundSynth.playSelect();
  }, [cancelAi, practiceStartTurn]);

  const handleReplayPracticeSnapshot = useCallback(() => {
    if (!practiceSnapshot) {
      handleEnterPracticeSetup();
      return;
    }
    cancelAi();
    const resolvedTurn = resolvePracticeStartTurn(
      practiceSnapshot.board,
      practiceSnapshot.turn,
      practiceSnapshot.playerColor,
    );
    const restored = createPracticeGameState(practiceSnapshot.board, resolvedTurn);
    nextPieceIdRef.current = getMaxPieceId(restored.board) + 1;
    setPlayerColor(practiceSnapshot.playerColor);
    setPracticeStartTurn(practiceSnapshot.turn);
    setGameState(restored);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromo(null);
    setPracticeMoveFrom(null);
    setPracticeNotice(null);
    setPracticeSubMode('play');
    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.setHintMove(null);
    sceneRef.current?.setPlayerSide(practiceSnapshot.playerColor, true);
    sceneRef.current?.syncGameState(restored);
    soundSynth.playSelect();
  }, [cancelAi, practiceSnapshot, handleEnterPracticeSetup]);

  const handleForceAiMove = useCallback(() => {
    const current = gameStateRef.current;
    if (gameModeRef.current !== 'practice' || practiceSubModeRef.current !== 'play') return;
    const aiColor = oppositeColor(playerColorRef.current);
    const aiMoves = generateLegalMovesFromBoard(
      current.board,
      aiColor,
      current.castling,
      current.enPassantSquare,
    );
    if (aiMoves.length === 0) {
      setPracticeNotice('Tidak ada bidak AI yang bisa melangkah.');
      return;
    }
    soundSynth.unlock();
    cancelAi();
    setPracticeNotice(null);
    const forced = forceTurnForSide(current, aiColor);
    setGameState(forced);
    triggerAiMove(forced);
  }, [cancelAi, triggerAiMove]);

  const handleUndo = useCallback(() => {
    const state = gameStateRef.current;
    if (state.undoStack.length === 0) return;
    cancelAi();
    // If it's the player's turn and AI already replied, undo both plies
    const steps = state.turn === playerColorRef.current && state.undoStack.length >= 2 ? 2 : 1;
    const prev = undoMoves(state, steps);
    if (gameModeRef.current === 'practice') {
      const { status, winner } = evaluatePracticeStatus(
        prev.board,
        prev.turn,
        prev.castling,
        prev.enPassantSquare,
      );
      prev.status = status;
      prev.winner = winner;
      setPracticeNotice(null);
    }
    setGameState(prev);
    setMoveExplanations((old) => {
      const next = old.slice(0, Math.max(0, prev.history.length));
      if (gameModeRef.current === 'tutorial') {
        const lastEnemy = [...next].reverse().find((item) => item.kind === 'enemy') ?? null;
        setActiveExplanation(lastEnemy);
      } else {
        setActiveExplanation(null);
      }
      return next;
    });
    setExplanationCollapsed(false);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromo(null);
    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.setHintMove(null);
    sceneRef.current?.syncGameState(prev);
    soundSynth.playSelect();
  }, [cancelAi]);

  const handleHint = useCallback(() => {
    const state = gameStateRef.current;
    if (gameModeRef.current !== 'tutorial') return;
    if (phaseRef.current !== 'playing' || isGameOver(state)) return;
    if (state.turn !== playerColorRef.current || hintLoading) return;
    soundSynth.unlock();
    setHintLoading(true);
    const diff = getDifficultyByIndex(3); // Expert hint strength
    window.setTimeout(() => {
      const res = findBestMove({
        board: state.board,
        turn: state.turn,
        castling: state.castling,
        enPassantSquare: state.enPassantSquare,
        uciHistory: toUciHistory(state),
        difficulty: { ...diff, timeBudgetMs: 450, depth: 3 },
      });
      setHintLoading(false);
      if (res.move && phaseRef.current === 'playing') {
        sceneRef.current?.setHintMove(res.move);
        setActiveExplanation(explainMove(state, res.move, 'hint'));
        setExplanationCollapsed(false);
        soundSynth.playSelect();
      }
    }, 20);
  }, [hintLoading]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundSynth.setMuted(next);
      return next;
    });
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraPreset((prev) => {
      const idx = (CAMERA_ORDER.indexOf(prev) + 1) % CAMERA_ORDER.length;
      const next = CAMERA_ORDER[idx];
      sceneRef.current?.setCameraPreset(next, false);
      return next;
    });
  }, []);

  const handleFlipBoard = useCallback(() => {
    sceneRef.current?.flipBoard();
    soundSynth.playSelect();
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (phaseRef.current === 'playing') {
      cancelAi();
      setPhase('paused');
      sceneRef.current?.setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      setPhase('playing');
      sceneRef.current?.setPhase('playing');
    }
  }, [cancelAi]);

  const handleReturnTitle = useCallback(() => {
    cancelAi();
    const fresh = createInitialGameState();
    nextPieceIdRef.current = getMaxPieceId(fresh.board) + 1;
    setGameState(fresh);
    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromo(null);
    setActiveExplanation(null);
    setExplanationCollapsed(false);
    setMoveExplanations([]);
    setPracticeSubMode('setup');
    setPracticeMoveFrom(null);
    setPracticeNotice(null);
    setPhase('title');
    sceneRef.current?.setSelection(null, []);
    sceneRef.current?.setHintMove(null);
    sceneRef.current?.syncGameState(fresh);
    sceneRef.current?.setPhase('title');
  }, [cancelAi]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'range') {
        // Allow arrow keys to adjust slider naturally
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      }

      if (phaseRef.current === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startNewGame(playerColorRef.current);
        }
        return;
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (pendingPromoRef.current) {
          setPendingPromo(null);
          return;
        }
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          e.preventDefault();
          handlePauseToggle();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      } else if (e.key === 'z' || e.key === 'Z') {
        if (phaseRef.current === 'playing') handleUndo();
      } else if (e.key === 'f' || e.key === 'F') {
        if (phaseRef.current === 'playing') handleFlipBoard();
      } else if (e.key === 'r' || e.key === 'R') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'gameover') {
          startNewGame(playerColorRef.current);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startNewGame, handlePauseToggle, handleToggleMute, handleUndo, handleFlipBoard]);

  // Material advantage readout
  const material = useMemo(() => getMaterialScore(gameState.board), [gameState.board]);
  const playerAdv = playerColor === 'w' ? material.diff : -material.diff;
  const playerCapturedCount =
    playerColor === 'w' ? gameState.capturedBlack.length : gameState.capturedWhite.length;

  // Group SAN history into move pairs
  const moveRows = useMemo(() => {
    const rows: { num: number; w: string; b?: string }[] = [];
    for (let i = 0; i < gameState.history.length; i += 2) {
      rows.push({
        num: Math.floor(i / 2) + 1,
        w: gameState.history[i].san,
        b: gameState.history[i + 1]?.san,
      });
    }
    return rows;
  }, [gameState.history]);

  const playerPieceCount = playerColor === 'w' ? whitePieceCount : blackPieceCount;
  const turnLabel =
    isPractice && practiceSubMode === 'setup'
      ? 'Atur Posisi Bidak'
      : isPractice
        ? gameState.status === 'checkmate'
          ? 'Skakmat'
          : gameState.status === 'check'
            ? gameState.turn === playerColor
              ? 'Skak! Giliran Anda'
              : 'Skak! AI Berpikir...'
            : gameState.turn === playerColor
              ? playerPieceCount === 0
                ? 'Bidak Anda Kosong'
                : 'Giliran Anda'
              : aiThinking
                ? 'AI Berpikir...'
                : 'Giliran AI'
        : isGameOver(gameState)
          ? gameState.status === 'checkmate'
            ? 'Skakmat'
            : 'Seri'
          : gameState.status === 'check'
            ? gameState.turn === playerColor
              ? 'Skak! Giliran Anda'
              : 'Skak! AI Berpikir...'
            : gameState.turn === playerColor
              ? 'Giliran Anda'
              : 'AI Berpikir...';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#161a22]">
      {/* Isolated Full-Viewport WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* TITLE SCREEN OVERLAY */}
      {phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 hud-safe-top hud-safe-bottom">
          {/* Calm top emblem over dark horizon negative space */}
          <div className="flex flex-col items-center pt-1">
            <TitleLockup />
          </div>

          {/* Bottom-anchored start & difficulty slider panel keeping the 3D board unobstructed above */}
          <div className="pointer-events-auto mt-auto w-full max-w-[460px] rounded-xl bg-[#12161d]/93 border border-[#d4af63]/34 px-5 py-4 sm:px-6 sm:py-4.5 shadow-2xl">
            {/* Distinct Screen Selector: Bermain / Tutorial / Latihan */}
            <div
              className="mb-3.5 grid grid-cols-3 gap-1.5 rounded-lg bg-[#1d222c] border border-[#323a48] p-1"
              role="group"
              aria-label="Pilih mode permainan"
            >
              <button
                type="button"
                onClick={() => {
                  setGameMode('classic');
                  soundSynth.playSelect();
                }}
                aria-pressed={gameMode === 'classic'}
                className={`flex items-center justify-center gap-1 rounded-md py-2 px-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  gameMode === 'classic'
                    ? 'bg-[#d4af63] text-[#16120c]'
                    : 'text-[#c9bfa9] hover:text-[#f2ece1]'
                }`}
              >
                <Swords className="w-3.5 h-3.5" />
                Bermain
              </button>
              <button
                type="button"
                onClick={() => {
                  setGameMode('tutorial');
                  soundSynth.playSelect();
                }}
                aria-pressed={gameMode === 'tutorial'}
                className={`flex items-center justify-center gap-1 rounded-md py-2 px-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  gameMode === 'tutorial'
                    ? 'bg-[#52c4a0] text-[#0e1916]'
                    : 'text-[#c9bfa9] hover:text-[#f2ece1]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Tutorial
              </button>
              <button
                type="button"
                onClick={() => {
                  setGameMode('practice');
                  soundSynth.playSelect();
                }}
                aria-pressed={gameMode === 'practice'}
                className={`flex items-center justify-center gap-1 rounded-md py-2 px-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  gameMode === 'practice'
                    ? 'bg-[#6ba8e5] text-[#0e1924]'
                    : 'text-[#c9bfa9] hover:text-[#f2ece1]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Latihan
              </button>
            </div>

            <DifficultySlider
              value={difficultyIndex}
              onChange={setDifficultyIndex}
              showDescription
            />

            <p className="mt-2 text-[11px] text-[#b8ae99] text-center">
              {gameMode === 'tutorial'
                ? 'Layar Tutorial: penjelasan langkah lawan, incaran berikutnya & tombol Saran.'
                : gameMode === 'practice'
                  ? 'Layar Latihan: atur bebas semua bidak Putih & Hitam — AI langsung jalan walau 1, 2, 3 bidak.'
                  : 'Layar Bermain Asli: pertandingan murni tanpa bantuan & tanpa kartu penjelasan.'}
            </p>

            <div className="mt-3 flex items-center justify-between gap-3">
              {/* Side selector */}
              <div
                className="flex items-center rounded-lg bg-[#1d222c] border border-[#323a48] p-0.5 shrink-0"
                role="group"
                aria-label="Pilih warna bidak"
              >
                <button
                  type="button"
                  onClick={() => {
                    setPlayerColor('w');
                    soundSynth.playSelect();
                  }}
                  aria-pressed={playerColor === 'w'}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    playerColor === 'w'
                      ? 'bg-[#e6dac3] text-[#16120c]'
                      : 'text-[#c9bfa9] hover:text-[#f2ece1]'
                  }`}
                >
                  <ChessPieceSvg
                    type="k"
                    fill={playerColor === 'w' ? '#16120c' : '#e6dac3'}
                    stroke="none"
                    className="w-3.5 h-3.5"
                  />
                  Putih
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayerColor('b');
                    soundSynth.playSelect();
                  }}
                  aria-pressed={playerColor === 'b'}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    playerColor === 'b'
                      ? 'bg-[#2a303c] text-[#f2ece1] border border-[#d4af63]/60'
                      : 'text-[#c9bfa9] hover:text-[#f2ece1]'
                  }`}
                >
                  <ChessPieceSvg
                    type="k"
                    fill={playerColor === 'b' ? '#d4af63' : '#586173'}
                    stroke="none"
                    className="w-3.5 h-3.5"
                  />
                  Hitam
                </button>
              </div>

              {/* Primary Start CTA */}
              <button
                type="button"
                data-start="true"
                onClick={() => startNewGame(playerColor, gameMode)}
                className={`flex-1 rounded-lg py-2.5 px-5 text-sm font-semibold active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap ${
                  gameMode === 'tutorial'
                    ? 'bg-[#52c4a0] text-[#0e1916] hover:bg-[#6bd4b4]'
                    : gameMode === 'practice'
                      ? 'bg-[#6ba8e5] text-[#0e1924] hover:bg-[#82b9ef]'
                      : 'bg-[#d4af63] text-[#16120c] hover:bg-[#e3c177]'
                }`}
              >
                {gameMode === 'tutorial'
                  ? 'Mulai Tutorial'
                  : gameMode === 'practice'
                    ? 'Buka Latihan'
                    : 'Mulai Bermain'}
              </button>
            </div>
          </div>

          {/* Single flat high-contrast control hint */}
          <p
            className="mt-2.5 text-[11px] sm:text-xs text-[#e2d8c3] tracking-wide text-center"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.95), 0 0 12px rgba(0,0,0,0.9)' }}
          >
            Klik Bidak untuk Melangkah · Seret untuk Putar Kamera · Gulir untuk Zoom · Esc Jeda
          </p>
        </div>
      )}

      {/* PLAYING / PAUSED HUD (zero backdrop-filter over active WebGL canvas) */}
      {phase !== 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-3 sm:px-4 hud-safe-top hud-safe-bottom">
          {/* Top Zone: Status Row + Live Move Explanation Card */}
          <div className="flex flex-col w-full">
          {/* Top Perimeter Row */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-Left Compact Turn & Material Cluster */}
            <div className="pointer-events-auto min-w-0 flex items-center gap-2 sm:gap-3 rounded-lg bg-[#12161d]/92 border border-[#d4af63]/30 px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-lg">
              <div className="hidden sm:flex items-center justify-center w-8 h-8 rounded-md bg-[#1f2530] border border-[#323a48] shrink-0">
                <ChessPieceSvg
                  type="k"
                  fill={gameState.turn === 'w' ? '#e6dac3' : '#2a303c'}
                  stroke={gameState.turn === 'w' ? '#16120c' : '#d4af63'}
                  className="w-5 h-5"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <div
                  className={`text-xs sm:text-sm font-semibold whitespace-nowrap truncate ${
                    gameState.status === 'check' || gameState.status === 'checkmate'
                      ? 'text-[#e06b62]'
                      : 'text-[#f2ece1]'
                  }`}
                >
                  {turnLabel}
                </div>
                <div className="mt-0.5 text-[10px] sm:text-[11px] text-[#b8ae99] tabular-nums flex items-center gap-1 sm:gap-1.5 whitespace-nowrap">
                  <span>L.{gameState.fullMoveNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {playerAdv > 0 ? `+${playerAdv}` : playerAdv < 0 ? `${playerAdv}` : '0'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: currentDifficulty.accentColor }}>
                    {currentDifficulty.label}
                  </span>
                  {isTutorial && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#52c4a0]">Tutorial</span>
                    </>
                  )}
                  {isPractice && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#6ba8e5]">
                        Latihan{practiceSubMode === 'setup' ? ' · Atur' : ''}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Top-Right Compact Utility Icon Bar */}
            <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleCycleCamera();
                }}
                aria-label={`Sudut kamera: ${CAMERA_LABELS[cameraPreset]}`}
                title={`Kamera: ${CAMERA_LABELS[cameraPreset]}`}
                className="flex h-8 w-8 sm:w-auto sm:h-9 items-center justify-center gap-1.5 rounded-lg bg-[#12161d]/92 border border-[#d4af63]/28 sm:px-2.5 text-xs font-medium text-[#e5dcc9] hover:border-[#d4af63]/65 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5 text-[#d4af63]" />
                <span className="hidden sm:inline">{CAMERA_LABELS[cameraPreset]}</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleUndo();
                }}
                disabled={gameState.undoStack.length === 0}
                aria-label="Urungkan langkah [Z]"
                title="Urungkan langkah [Z]"
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#12161d]/92 border border-[#d4af63]/28 text-[#e5dcc9] hover:border-[#d4af63]/65 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                aria-label={muted ? 'Nyalakan suara [M]' : 'Matikan suara [M]'}
                title={muted ? 'Nyalakan suara [M]' : 'Matikan suara [M]'}
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#12161d]/92 border border-[#d4af63]/28 text-[#e5dcc9] hover:border-[#d4af63]/65 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handlePauseToggle();
                }}
                aria-label="Jeda permainan [P]"
                title="Jeda [P]"
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#12161d]/92 border border-[#d4af63]/28 text-[#e5dcc9] hover:border-[#d4af63]/65 transition-colors cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (isPractice) {
                    if (practiceSubMode === 'setup') handlePracticeResetStandard();
                    else handleReplayPracticeSnapshot();
                  } else {
                    startNewGame(playerColor);
                  }
                }}
                aria-label={
                  isPractice
                    ? practiceSubMode === 'setup'
                      ? 'Kembalikan posisi standar'
                      : 'Ulang posisi latihan'
                    : 'Mulai ulang permainan [R]'
                }
                title={isPractice ? 'Ulang posisi latihan' : 'Ulang [R]'}
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#12161d]/92 border border-[#d4af63]/28 text-[#e5dcc9] hover:border-[#d4af63]/65 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>

          {/* Live Enemy Move & Hint Explanation Card (Tutorial Screen ONLY) */}
          {isTutorial && activeExplanation && (
            <div className="flex justify-center sm:justify-start">
              <MoveExplanationCard
                explanation={activeExplanation}
                collapsed={explanationCollapsed}
                onToggleCollapse={() => setExplanationCollapsed((prev) => !prev)}
                onClose={() => setActiveExplanation(null)}
              />
            </div>
          )}
          </div>

          {/* Optional compact move history drawer (closed by default so board is unobstructed) */}
          {historyOpen && (
            <aside
              aria-label="Riwayat langkah"
              className="pointer-events-auto self-end my-auto max-h-[50vh] w-52 overflow-y-auto rounded-lg bg-[#141820]/92 border border-[#d4af63]/28 p-3 shadow-xl"
            >
              <div className="mb-2 flex items-center justify-between border-b border-[#2c3340] pb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d4af63]">
                  Riwayat
                </span>
                <span className="text-[11px] text-[#9c927f] tabular-nums">
                  {gameState.history.length}
                </span>
              </div>
              {moveRows.length === 0 ? (
                <p className="text-[11px] text-[#8e8575]">Belum ada langkah.</p>
              ) : (
                <div className="flex flex-col gap-0.5 text-xs tabular-nums">
                  {moveRows.map((row, idx) => {
                    const whiteExp = moveExplanations[idx * 2];
                    const blackExp = moveExplanations[idx * 2 + 1];
                    return (
                      <div key={row.num} className="grid grid-cols-[26px_1fr_1fr] gap-1 py-0.5">
                        <span className="text-[#8a8272]">{row.num}.</span>
                        {isTutorial ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (whiteExp) {
                                setActiveExplanation(whiteExp);
                                setExplanationCollapsed(false);
                              }
                            }}
                            className="text-left text-[#f2ece1] font-medium hover:text-[#d4af63] transition-colors cursor-pointer"
                            title="Lihat penjelasan langkah"
                          >
                            {row.w}
                          </button>
                        ) : (
                          <span className="text-[#f2ece1] font-medium">{row.w}</span>
                        )}
                        {row.b ? (
                          isTutorial ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (blackExp) {
                                  setActiveExplanation(blackExp);
                                  setExplanationCollapsed(false);
                                }
                              }}
                              className="text-left text-[#c9bfa9] hover:text-[#d4af63] transition-colors cursor-pointer"
                              title="Lihat penjelasan langkah"
                            >
                              {row.b}
                            </button>
                          ) : (
                            <span className="text-[#c9bfa9]">{row.b}</span>
                          )
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          )}

          {/* Bottom Zone: Practice Setup Editor OR Collapsible Control Dock */}
          <div className="flex flex-col items-center w-full">
            {isPractice && practiceSubMode === 'play' && practiceNotice && (
              <div
                role="status"
                className="pointer-events-auto mb-1.5 rounded-lg bg-[#15202e]/95 border border-[#6ba8e5]/50 px-3 py-1.5 text-[11px] sm:text-xs font-medium text-[#dcedff] shadow-lg text-center"
              >
                {practiceNotice}
              </div>
            )}

            {isPractice && practiceSubMode === 'setup' ? (
              <PracticeSetupPanel
                tool={practiceTool}
                brush={practiceBrush}
                playerColor={playerColor}
                startTurn={practiceStartTurn}
                totalPieces={totalPieceCount}
                whiteCount={whitePieceCount}
                blackCount={blackPieceCount}
                selectedMoveFromAlg={practiceMoveFrom !== null ? squareToAlgebraic(practiceMoveFrom) : null}
                onSelectTool={(t) => {
                  setPracticeTool(t);
                  setPracticeMoveFrom(null);
                  sceneRef.current?.setSelection(null, []);
                  soundSynth.playSelect();
                }}
                onSelectBrush={(b) => {
                  setPracticeBrush(b);
                  setPracticeTool('place');
                  setPracticeMoveFrom(null);
                  sceneRef.current?.setSelection(null, []);
                  soundSynth.playSelect();
                }}
                onPlayerColorChange={handlePracticePlayerColor}
                onStartTurnChange={handlePracticeStartTurn}
                onClearBoard={handlePracticeClear}
                onResetStandard={handlePracticeResetStandard}
                onStartPractice={handleStartPractice}
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setDockOpen((prev) => !prev)}
                  aria-expanded={dockOpen}
                  className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-md rounded-b-sm bg-[#141820]/90 border border-[#d4af63]/28 px-3 py-1 text-[11px] font-medium text-[#d6ccb8] hover:text-[#f2ece1] hover:border-[#d4af63]/55 transition-colors cursor-pointer"
                >
                  {dockOpen ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      Sembunyikan Kontrol
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      Level AI: <span style={{ color: currentDifficulty.accentColor }}>{currentDifficulty.label}</span>
                    </>
                  )}
                </button>

                <div
                  className={`pointer-events-auto w-full max-w-[780px] rounded-xl bg-[#141820]/92 border border-[#d4af63]/30 px-4 py-2.5 sm:px-5 sm:py-3 shadow-2xl transition-all duration-200 ${
                    dockOpen
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 translate-y-6 pointer-events-none hidden'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
                    {/* Primary Difficulty Slider with graduated Easy-Medium-Hard-Expert-Advance line above knob */}
                    <div className="flex-1 min-w-0">
                      <DifficultySlider
                        value={difficultyIndex}
                        onChange={setDifficultyIndex}
                        compact
                      />
                    </div>

                    {/* Compact divider */}
                    <div className="hidden sm:block w-px h-12 bg-[#323a48]" aria-hidden="true" />

                    {/* Compact secondary actions */}
                    <div className="flex flex-wrap items-center justify-center gap-1.5 shrink-0">
                      {isPractice && (
                        <>
                          <button
                            type="button"
                            onClick={handleEnterPracticeSetup}
                            className="flex items-center gap-1.5 rounded-lg bg-[#1a2634] border border-[#6ba8e5]/45 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#dcedff] hover:border-[#6ba8e5] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Wrench className="w-3.5 h-3.5 text-[#6ba8e5]" />
                            Atur Posisi
                          </button>
                          <button
                            type="button"
                            onClick={handleReplayPracticeSnapshot}
                            className="flex items-center gap-1.5 rounded-lg bg-[#1f2530] border border-[#343d4d] px-2.5 sm:px-3 py-2 text-xs font-medium text-[#e5dcc9] hover:border-[#6ba8e5]/70 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-[#6ba8e5]" />
                            Ulang Posisi
                          </button>
                          <button
                            type="button"
                            onClick={handleForceAiMove}
                            disabled={aiThinking}
                            className="flex items-center gap-1.5 rounded-lg bg-[#1f2d27] border border-[#5ea878]/50 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#dcf2e4] hover:border-[#5ea878] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5 text-[#5ea878]" />
                            AI Jalan
                          </button>
                        </>
                      )}
                      {isTutorial && (
                        <button
                          type="button"
                          onClick={handleHint}
                          disabled={hintLoading || aiThinking || isGameOver(gameState) || gameState.turn !== playerColor}
                          className="flex items-center gap-1.5 rounded-lg bg-[#1f2530] border border-[#52c4a0]/45 px-3 py-2 text-xs font-medium text-[#e5dcc9] hover:border-[#52c4a0] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-[#52c4a0]" />
                          Saran
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleFlipBoard}
                        className="flex items-center gap-1.5 rounded-lg bg-[#1f2530] border border-[#343d4d] px-2.5 sm:px-3 py-2 text-xs font-medium text-[#e5dcc9] hover:border-[#d4af63]/65 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-[#d4af63]" />
                        Putar
                      </button>
                      {!isPractice && (
                        <button
                          type="button"
                          onClick={() => setHistoryOpen((prev) => !prev)}
                          aria-pressed={historyOpen}
                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            historyOpen
                              ? 'bg-[#2a313e] border-[#d4af63]/70 text-[#f2ece1]'
                              : 'bg-[#1f2530] border-[#343d4d] text-[#e5dcc9] hover:border-[#d4af63]/65'
                          }`}
                        >
                          <List className="w-3.5 h-3.5 text-[#d4af63]" />
                          Langkah
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Pawn Promotion Chooser Modal */}
      {pendingPromo && (
        <PromotionModal
          color={playerColor}
          onSelect={(piece) => commitMove(pendingPromo.from, pendingPromo.to, piece)}
          onCancel={() => {
            setPendingPromo(null);
            setSelectedSquare(null);
            setLegalMoves([]);
            sceneRef.current?.setSelection(null, []);
          }}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          gameMode={gameMode}
          onResume={handlePauseToggle}
          onSelectMode={(nextMode) => {
            setGameMode(nextMode);
            sceneRef.current?.setHintMove(null);
            setPracticeNotice(null);
            if (nextMode === 'practice') {
              const editState = createPracticeGameState(gameStateRef.current.board, playerColorRef.current);
              nextPieceIdRef.current = getMaxPieceId(editState.board) + 1;
              setGameState(editState);
              setPracticeStartTurn(playerColorRef.current);
              setPracticeSubMode('setup');
              setActiveExplanation(null);
              sceneRef.current?.setSelection(null, []);
              sceneRef.current?.syncGameState(editState);
            } else if (nextMode === 'classic') {
              setActiveExplanation(null);
            } else {
              const lastEnemy = [...moveExplanations].reverse().find((item) => item.kind === 'enemy') ?? null;
              setActiveExplanation(lastEnemy);
              setExplanationCollapsed(false);
            }
            setPhase('playing');
            sceneRef.current?.setPhase('playing');
          }}
          onRestart={() => {
            if (isPractice) {
              if (practiceSubMode === 'setup') {
                handlePracticeResetStandard();
                setPhase('playing');
                sceneRef.current?.setPhase('playing');
              } else {
                handleReplayPracticeSnapshot();
                setPhase('playing');
                sceneRef.current?.setPhase('playing');
              }
            } else {
              startNewGame(playerColor);
            }
          }}
          onTitle={handleReturnTitle}
        />
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && (
        <GameOverModal
          status={gameState.status}
          winner={gameState.winner}
          playerColor={playerColor}
          totalMoves={gameState.fullMoveNumber}
          capturedCount={playerCapturedCount}
          durationSec={matchDurationSec}
          difficulty={currentDifficulty}
          gameMode={gameMode}
          onPlayAgain={() => startNewGame(playerColor)}
          onTitle={handleReturnTitle}
        />
      )}

      {/* Unused constant guard so tree-shaker keeps all 5 tiers */}
      <span className="sr-only">{DIFFICULTY_LEVELS.length}</span>
    </div>
  );
}
