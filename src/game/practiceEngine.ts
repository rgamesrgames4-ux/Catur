import {
  cloneBoard,
  findKingSquare,
  generateLegalMovesFromBoard,
  getPositionKey,
  INITIAL_FEN,
  isKingInCheck,
  makeMove,
  oppositeColor,
  createStateFromFen,
} from './chessEngine';
import { CastlingRights, Color, GameState, GameStatus, Move, Piece, PieceType, Square } from './types';

export type PracticeTool = 'place' | 'move' | 'erase';

export type PracticeSubMode = 'setup' | 'play';

export interface PracticeBrush {
  color: Color;
  type: PieceType;
}

export interface PracticeBoardSnapshot {
  board: (Piece | null)[];
  turn: Color;
  playerColor: Color;
}

export function createEmptyBoard(): (Piece | null)[] {
  return new Array<Piece | null>(64).fill(null);
}

export function getMaxPieceId(board: (Piece | null)[]): number {
  let max = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.id > max) max = p.id;
  }
  return max;
}

export function countPieces(board: (Piece | null)[], color?: Color): number {
  let count = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    if (!color || p.color === color) count++;
  }
  return count;
}

export function inferCastlingRights(board: (Piece | null)[]): CastlingRights {
  const wKing = board[60]; // e1
  const bKing = board[4]; // e8
  return {
    wK: Boolean(wKing?.color === 'w' && wKing.type === 'k' && board[63]?.color === 'w' && board[63]?.type === 'r'),
    wQ: Boolean(wKing?.color === 'w' && wKing.type === 'k' && board[56]?.color === 'w' && board[56]?.type === 'r'),
    bK: Boolean(bKing?.color === 'b' && bKing.type === 'k' && board[7]?.color === 'b' && board[7]?.type === 'r'),
    bQ: Boolean(bKing?.color === 'b' && bKing.type === 'k' && board[0]?.color === 'b' && board[0]?.type === 'r'),
  };
}

/**
 * Places a piece onto a square in free-setup mode.
 * If placing a King and the same color already has a King elsewhere on the board,
 * moves/replaces the old King so each side never ends up with duplicate Kings.
 */
export function placePieceOnBoard(
  board: (Piece | null)[],
  sq: Square,
  type: PieceType,
  color: Color,
  nextId: number,
): { board: (Piece | null)[]; nextId: number } {
  if (sq < 0 || sq >= 64) return { board, nextId };
  const next = cloneBoard(board);
  if (type === 'k') {
    for (let i = 0; i < 64; i++) {
      const existing = next[i];
      if (i !== sq && existing && existing.color === color && existing.type === 'k') {
        next[i] = null;
      }
    }
  }
  next[sq] = { type, color, id: nextId };
  return { board: next, nextId: nextId + 1 };
}

export function removePieceFromBoard(board: (Piece | null)[], sq: Square): (Piece | null)[] {
  if (sq < 0 || sq >= 64) return board;
  if (!board[sq]) return board;
  const next = cloneBoard(board);
  next[sq] = null;
  return next;
}

export function movePieceFreely(board: (Piece | null)[], from: Square, to: Square): (Piece | null)[] {
  if (from < 0 || from >= 64 || to < 0 || to >= 64 || from === to) return board;
  const moving = board[from];
  if (!moving) return board;
  const next = cloneBoard(board);
  next[to] = { ...moving };
  next[from] = null;
  return next;
}

export function evaluatePracticeStatus(
  board: (Piece | null)[],
  turn: Color,
  castling: CastlingRights,
  enPassantSquare: Square | null,
): { status: GameStatus; winner: Color | null } {
  const ownKing = findKingSquare(board, turn);
  const inCheck = ownKing !== -1 && isKingInCheck(board, turn);
  const legal = generateLegalMovesFromBoard(board, turn, castling, enPassantSquare);

  if (ownKing !== -1 && legal.length === 0) {
    if (inCheck) {
      return { status: 'checkmate', winner: oppositeColor(turn) };
    }
    return { status: 'stalemate', winner: null };
  }

  if (inCheck) {
    return { status: 'check', winner: null };
  }

  // Never end a practice drill early due to insufficient material, repetition, or 50-move rule
  return { status: 'playing', winner: null };
}

export function createPracticeGameState(board: (Piece | null)[], turn: Color): GameState {
  const nextBoard = cloneBoard(board);
  const castling = inferCastlingRights(nextBoard);
  const { status, winner } = evaluatePracticeStatus(nextBoard, turn, castling, null);

  const state: GameState = {
    board: nextBoard,
    turn,
    castling,
    enPassantSquare: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    capturedWhite: [],
    capturedBlack: [],
    positionCounts: new Map<string, number>(),
    history: [],
    lastMove: null,
    status,
    winner,
    undoStack: [],
  };

  state.positionCounts.set(getPositionKey(state), 1);
  return state;
}

export function createPracticeInitialBoard(): (Piece | null)[] {
  return cloneBoard(createStateFromFen(INITIAL_FEN).board);
}

/**
 * Determines which color should move when Practice starts.
 * If the chosen starting side has 0 legal moves (e.g., player left their own side empty
 * and placed only 1, 2, or 3 AI pieces), automatically give the turn to the AI side
 * so the computer moves immediately.
 */
export function resolvePracticeStartTurn(
  board: (Piece | null)[],
  preferredTurn: Color,
  playerColor: Color,
): Color {
  const aiColor = oppositeColor(playerColor);
  const castling = inferCastlingRights(board);
  const prefMoves = generateLegalMovesFromBoard(board, preferredTurn, castling, null);
  if (prefMoves.length > 0) return preferredTurn;

  const aiMoves = generateLegalMovesFromBoard(board, aiColor, castling, null);
  if (aiMoves.length > 0) return aiColor;

  return preferredTurn;
}

/**
 * Returns legal moves for a color in practice mode while guarding against
 * accidentally capturing a King if the user configured an unusual starting board.
 */
export function getSafePracticeMoves(state: GameState, color: Color = state.turn): Move[] {
  const raw = generateLegalMovesFromBoard(state.board, color, state.castling, state.enPassantSquare);
  const nonKingCap = raw.filter((m) => m.captured !== 'k');
  return nonKingCap.length > 0 ? nonKingCap : raw;
}

/**
 * Applies a move in practice mode without ending the drill on insufficient material,
 * 50-move rule, or threefold repetition.
 */
export function makePracticeMove(
  state: GameState,
  requestedMove: { from: Square; to: Square; promotion?: PieceType },
): { nextState: GameState; move: Move; captured: Piece | null } | null {
  const result = makeMove(state, requestedMove);
  if (!result) return null;

  const { nextState, move, captured } = result;
  const { status, winner } = evaluatePracticeStatus(
    nextState.board,
    nextState.turn,
    nextState.castling,
    nextState.enPassantSquare,
  );
  nextState.status = status;
  nextState.winner = winner;

  return { nextState, move, captured };
}

/**
 * Re-opens a practice turn for the AI directly (used by the "AI Jalan" button
 * or when practicing 1-side drills with only AI pieces on the board).
 */
export function forceTurnForSide(state: GameState, targetTurn: Color): GameState {
  if (state.turn === targetTurn) return state;
  const nextState: GameState = {
    ...state,
    board: cloneBoard(state.board),
    castling: { ...state.castling },
    enPassantSquare: null,
    positionCounts: new Map(state.positionCounts),
    history: [...state.history],
    capturedWhite: state.capturedWhite.map((p) => ({ ...p })),
    capturedBlack: state.capturedBlack.map((p) => ({ ...p })),
    undoStack: [...state.undoStack],
    turn: targetTurn,
  };
  const { status, winner } = evaluatePracticeStatus(
    nextState.board,
    nextState.turn,
    nextState.castling,
    nextState.enPassantSquare,
  );
  nextState.status = status;
  nextState.winner = winner;
  return nextState;
}

export function createPracticeSnapshot(board: (Piece | null)[], turn: Color, playerColor: Color): PracticeBoardSnapshot {
  return {
    board: cloneBoard(board),
    turn,
    playerColor,
  };
}
