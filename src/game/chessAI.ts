import {
  algebraicToSquare,
  applyMoveInPlace,
  cloneBoard,
  generateLegalMovesFromBoard,
  isKingInCheck,
  oppositeColor,
  squareToAlgebraic,
  undoMoveInPlace,
} from './chessEngine';
import {
  CastlingRights,
  Color,
  DifficultyConfig,
  Move,
  Piece,
  PieceType,
  Square,
} from './types';

// Centipawn material values
const MG_VALUE: Record<PieceType, number> = {
  p: 82,
  n: 337,
  b: 365,
  r: 477,
  q: 1025,
  k: 0,
};

const EG_VALUE: Record<PieceType, number> = {
  p: 94,
  n: 281,
  b: 297,
  r: 512,
  q: 936,
  k: 0,
};

const PHASE_WEIGHT: Record<PieceType, number> = {
  p: 0,
  n: 1,
  b: 1,
  r: 2,
  q: 4,
  k: 0,
};

// PeSTO tapered Piece-Square Tables (oriented from White's perspective, index 0 = a8, 63 = h1)
const MG_PST: Record<PieceType, readonly number[]> = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
     98, 134,  61,  95,  68, 126,  34, -11,
     -6,   7,  26,  31,  65,  56,  25, -20,
    -14,  13,   6,  21,  23,  12,  17, -23,
    -27,  -2,  -5,  12,  17,   6,  10, -25,
    -26,  -4,  -4, -10,   3,   3,  33, -12,
    -35,  -1, -20, -23, -15,  24,  38, -22,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: [
   -167, -89, -34, -49,  61, -97, -15,-107,
    -73, -41,  72,  36,  23,  62,   7, -17,
    -47,  60,  37,  65,  84, 129,  73,  44,
     -9,  17,  19,  53,  37,  69,  18,  22,
    -13,   4,  16,  13,  28,  19,  21,  -8,
    -23,  -9,  12,  10,  19,  17,  25, -16,
    -29, -53, -12,  -3,  -1,  18, -14, -19,
   -105, -21, -58, -33, -17, -28, -19, -23,
  ],
  b: [
    -29,   4, -82, -37, -25, -42,   7,  -8,
    -26,  16, -18, -13,  30,  59,  18, -47,
    -16,  37,  43,  40,  35,  50,  37,  -2,
     -4,   5,  19,  50,  37,  37,   7,  -2,
     -6,  13,  13,  26,  34,  12,  10,   4,
      0,  15,  15,  15,  14,  27,  18,  10,
      4,  15,  16,   0,   7,  21,  33,   1,
    -33,  -3, -14, -21, -13, -12, -39, -21,
  ],
  r: [
     32,  42,  32,  51,  63,   9,  31,  43,
     27,  32,  58,  62,  80,  67,  26,  44,
     -5,  19,  26,  36,  17,  45,  61,  16,
    -24, -11,   7,  26,  24,  35,  -8, -20,
    -36, -26, -12,  -1,   9,  -7,   6, -23,
    -45, -25, -16, -17,   3,   0,  -5, -33,
    -44, -16, -20,  -9,  -1,  11,  -6, -71,
    -19, -13,   1,  17,  16,   7, -37, -26,
  ],
  q: [
    -28,   0,  29,  12,  59,  44,  43,  45,
    -24, -39,  -5,   1, -16,  57,  28,  54,
    -13, -17,   7,   8,  29,  56,  47,  57,
    -27, -27, -16, -16,  -1,  17,  -2,   1,
     -9, -26,  -9, -10,  -2,  -4,   3,  -3,
    -14,   2, -11,  -2,  -5,   2,  14,   5,
    -35,  -8,  11,   2,   8,  15,  -3,   1,
     -1, -18,  -9,  10, -15, -25, -31, -50,
  ],
  k: [
    -65,  23,  16, -15, -56, -34,   2,  13,
     29,  -1, -20,  -7,  -8,  -4, -38, -29,
     -9,  24,   2, -16, -20,   6,  22, -22,
    -17, -20, -12, -27, -30, -25, -14, -36,
    -49,  -1, -27, -39, -46, -44, -33, -51,
    -14, -14, -22, -46, -44, -30, -15, -27,
      1,   7,  -8, -64, -43, -16,   9,   8,
    -15,  36,  12, -54,   8, -28,  24,  14,
  ],
};

const EG_PST: Record<PieceType, readonly number[]> = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
    178, 173, 158, 134, 147, 132, 165, 187,
     94, 100,  85,  67,  56,  53,  82,  84,
     32,  24,  13,   5,  -2,   4,  17,  17,
     13,   9,  -3,  -7,  -7,  -8,   3,  -1,
      4,   7,  -6,   1,   0,  -5,  -1,  -8,
     13,   8,   8,  10,  13,   0,   2,  -7,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: [
    -58, -38, -13, -28, -31, -27, -63, -99,
    -25,  -8, -25,  -2,  -9, -25, -24, -52,
    -24, -20,  10,   9,  -1,  -9, -19, -41,
    -17,   3,  22,  22,  22,  11,   8, -18,
    -18,  -6,  16,  25,  16,  17,   4, -18,
    -23,  -3,  -1,  15,  10,  -3, -20, -22,
    -42, -20, -10,  -5,  -2, -20, -23, -44,
    -29, -51, -23, -15, -22, -18, -50, -64,
  ],
  b: [
    -14, -21, -11,  -8,  -7,  -9, -17, -24,
     -8,  -4,   7, -12,  -3, -13,  -4, -14,
      2,  -8,   0,  -1,  -2,   6,   0,   4,
     -3,   9,  12,   9,  14,  10,   3,   2,
     -6,   3,  13,  19,   7,  10,  -3,  -9,
    -12,  -3,   8,  10,  13,   3,  -7, -15,
    -14, -18,  -7,  -1,   4,  -9, -15, -27,
    -23,  -9, -23,  -5,  -9, -16,  -5, -17,
  ],
  r: [
     13,  10,  18,  15,  12,  12,   8,   5,
     11,  13,  13,  11,  -3,   3,   8,   3,
      7,   7,   7,   5,   4,  -3,  -5,  -3,
      4,   3,  13,   1,   2,   1,  -1,   2,
      3,   5,   8,   4,  -5,  -6,  -8, -11,
     -4,   0,  -5,  -1,  -7, -12,  -8, -16,
     -6,  -6,   0,   2,  -9,  -9, -11,  -3,
     -9,   2,   3,  -1,  -5, -13,   4, -20,
  ],
  q: [
     -9,  22,  22,  27,  27,  19,  10,  20,
    -17,  20,  32,  41,  58,  25,  30,   0,
    -20,   6,   9,  49,  47,  35,  19,   9,
      3,  22,  24,  45,  57,  40,  57,  36,
    -18,  28,  19,  47,  31,  34,  39,  23,
    -16, -27,  15,   6,   9,  17,  10,   5,
    -22, -23, -30, -16, -16, -23, -36, -32,
    -33, -28, -22, -43,  -5, -32, -20, -41,
  ],
  k: [
    -74, -35, -18, -18, -11,  15,   4, -17,
    -12,  17,  14,  17,  17,  38,  23,  11,
     10,  17,  23,  15,  20,  45,  44,  13,
     -8,  22,  24,  27,  26,  33,  26,   3,
    -18,  -4,  21,  24,  27,  23,   9, -11,
    -19,  -3,  11,  21,  23,  16,   7,  -9,
    -27, -11,   4,  13,  14,   4,  -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43,
  ],
};

// Simple solid opening book keyed by UCI move history prefix
const OPENING_BOOK: Record<string, string[]> = {
  '': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
  e2e4: ['e7e5', 'c7c5', 'e7e6', 'c7c6'],
  d2d4: ['d7d5', 'g8f6', 'e7e6'],
  c2c4: ['e7e5', 'g8f6', 'c7c5'],
  g1f3: ['d7d5', 'g8f6', 'c7c5'],
  'e2e4 e7e5': ['g1f3', 'f1c4', 'b1c3'],
  'e2e4 c7c5': ['g1f3', 'b1c3'],
  'e2e4 e7e6': ['d2d4'],
  'e2e4 c7c6': ['d2d4'],
  'e2e4 e7e5 g1f3': ['b8c6', 'g8f6'],
  'e2e4 e7e5 g1f3 b8c6': ['f1b5', 'f1c4', 'd2d4'],
  'e2e4 e7e5 g1f3 b8c6 f1c4': ['f8c5', 'g8f6'],
  'e2e4 e7e5 g1f3 b8c6 f1b5': ['a7a6', 'g8f6'],
  'e2e4 c7c5 g1f3': ['d7d6', 'b8c6', 'e7e6'],
  'd2d4 d7d5': ['c2c4', 'g1f3', 'c1f4'],
  'd2d4 d7d5 c2c4': ['e7e6', 'c7c6', 'd5c4'],
  'd2d4 g8f6': ['c2c4', 'g1f3', 'c1f4'],
  'd2d4 g8f6 c2c4': ['e7e6', 'g7g6'],
  'd2d4 g8f6 c2c4 g7g6': ['b1c3', 'g1f3'],
};

const MATE_SCORE = 30000;
const INF = 100000;

// Deterministic PRNG for Zobrist hashing
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

const PIECE_INDEX: Record<PieceType, number> = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
const ZOBRIST_PIECE = new Uint32Array(2 * 6 * 64);
const ZOBRIST_CASTLE = new Uint32Array(16);
const ZOBRIST_EP = new Uint32Array(65);
const ZOBRIST_SIDE = 0x9e3779b9;

(() => {
  const rand = mulberry32(0xcafebabe);
  for (let i = 0; i < ZOBRIST_PIECE.length; i++) ZOBRIST_PIECE[i] = rand();
  for (let i = 0; i < ZOBRIST_CASTLE.length; i++) ZOBRIST_CASTLE[i] = rand();
  for (let i = 0; i < ZOBRIST_EP.length; i++) ZOBRIST_EP[i] = rand();
})();

function computeHash(
  board: (Piece | null)[],
  turn: Color,
  castling: CastlingRights,
  ep: Square | null,
): number {
  let h = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const c = p.color === 'w' ? 0 : 1;
    h ^= ZOBRIST_PIECE[(c * 6 + PIECE_INDEX[p.type]) * 64 + sq];
  }
  const cm =
    (castling.wK ? 1 : 0) |
    (castling.wQ ? 2 : 0) |
    (castling.bK ? 4 : 0) |
    (castling.bQ ? 8 : 0);
  h ^= ZOBRIST_CASTLE[cm];
  h ^= ZOBRIST_EP[ep !== null ? ep : 64];
  if (turn === 'b') h ^= ZOBRIST_SIDE;
  return h >>> 0;
}

const enum TTFlag {
  EXACT = 0,
  LOWER = 1,
  UPPER = 2,
}

interface TTEntry {
  key: number;
  depth: number;
  score: number;
  flag: TTFlag;
  bestMoveKey: number;
}

function encodeMoveKey(m: Move): number {
  return (m.from << 6) | m.to | (m.promotion ? (PIECE_INDEX[m.promotion] + 1) << 12 : 0);
}

export function evaluateBoard(board: (Piece | null)[], turn: Color, advancedEval: boolean): number {
  let mgScore = 0;
  let egScore = 0;
  let phase = 0;
  let wBishops = 0;
  let bBishops = 0;
  const wPawnsByFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const bPawnsByFile = [0, 0, 0, 0, 0, 0, 0, 0];

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const pstSq = p.color === 'w' ? sq : sq ^ 56;
    const mg = MG_VALUE[p.type] + MG_PST[p.type][pstSq];
    const eg = EG_VALUE[p.type] + EG_PST[p.type][pstSq];

    phase += PHASE_WEIGHT[p.type];

    if (p.color === 'w') {
      mgScore += mg;
      egScore += eg;
      if (p.type === 'b') wBishops++;
      else if (p.type === 'p') wPawnsByFile[sq & 7]++;
    } else {
      mgScore -= mg;
      egScore -= eg;
      if (p.type === 'b') bBishops++;
      else if (p.type === 'p') bPawnsByFile[sq & 7]++;
    }
  }

  // Bishop pair bonus
  if (wBishops >= 2) {
    mgScore += 28;
    egScore += 45;
  }
  if (bBishops >= 2) {
    mgScore -= 28;
    egScore -= 45;
  }

  // Pawn structure (doubled & isolated pawns) for Hard/Expert/Advance
  if (advancedEval) {
    for (let f = 0; f < 8; f++) {
      if (wPawnsByFile[f] > 1) {
        const pen = 14 * (wPawnsByFile[f] - 1);
        mgScore -= pen;
        egScore -= pen + 6;
      }
      if (bPawnsByFile[f] > 1) {
        const pen = 14 * (bPawnsByFile[f] - 1);
        mgScore += pen;
        egScore += pen + 6;
      }
      if (wPawnsByFile[f] > 0) {
        const left = f > 0 ? wPawnsByFile[f - 1] : 0;
        const right = f < 7 ? wPawnsByFile[f + 1] : 0;
        if (left === 0 && right === 0) {
          mgScore -= 12;
          egScore -= 10;
        }
      }
      if (bPawnsByFile[f] > 0) {
        const left = f > 0 ? bPawnsByFile[f - 1] : 0;
        const right = f < 7 ? bPawnsByFile[f + 1] : 0;
        if (left === 0 && right === 0) {
          mgScore += 12;
          egScore += 10;
        }
      }
    }
  }

  const mgPhase = Math.min(phase, 24);
  const egPhase = 24 - mgPhase;
  const tapered = Math.round((mgScore * mgPhase + egScore * egPhase) / 24);

  return turn === 'w' ? tapered : -tapered;
}

const MVV_ORDER: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

interface SearchContext {
  deadline: number;
  aborted: boolean;
  nodes: number;
  tt: Map<number, TTEntry>;
  killers: number[][];
  history: Int32Array;
  quiescenceDepth: number;
  advancedEval: boolean;
}

function scoreMove(m: Move, ttMoveKey: number, killers: number[], history: Int32Array, color: Color): number {
  const key = encodeMoveKey(m);
  if (key === ttMoveKey) return 1_000_000;
  let score = 0;
  if (m.captured) {
    score += 100_000 + MVV_ORDER[m.captured] * 100 - MVV_ORDER[m.piece];
  }
  if (m.promotion) {
    score += 90_000 + MVV_ORDER[m.promotion] * 100;
  }
  if (killers.includes(key)) {
    score += 50_000;
  }
  const cIdx = color === 'w' ? 0 : 1;
  score += history[cIdx * 4096 + (m.from << 6) + m.to];
  if (m.isCastle) score += 200;
  return score;
}

function quiescence(
  board: (Piece | null)[],
  turn: Color,
  castling: CastlingRights,
  ep: Square | null,
  alpha: number,
  beta: number,
  qDepth: number,
  ctx: SearchContext,
): number {
  ctx.nodes++;
  if ((ctx.nodes & 1023) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const standPat = evaluateBoard(board, turn, ctx.advancedEval);
  if (qDepth <= 0) return standPat;
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;

  const captures = generateLegalMovesFromBoard(board, turn, castling, ep, true);
  if (captures.length === 0) return standPat;

  captures.sort(
    (a, b) =>
      (b.captured ? MVV_ORDER[b.captured] * 10 : 0) - MVV_ORDER[b.piece] -
      ((a.captured ? MVV_ORDER[a.captured] * 10 : 0) - MVV_ORDER[a.piece]),
  );

  for (let i = 0; i < captures.length; i++) {
    const move = captures[i];
    // Delta pruning for hopeless captures
    if (move.captured && !move.promotion) {
      const gain = MG_VALUE[move.captured] + 200;
      if (standPat + gain < alpha) continue;
    }

    const { undo, nextEnPassant } = applyMoveInPlace(board, castling, ep, move);
    const score = -quiescence(board, oppositeColor(turn), castling, nextEnPassant, -beta, -alpha, qDepth - 1, ctx);
    undoMoveInPlace(board, castling, move, undo);

    if (ctx.aborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function negamax(
  board: (Piece | null)[],
  turn: Color,
  castling: CastlingRights,
  ep: Square | null,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
  ctx: SearchContext,
): number {
  ctx.nodes++;
  if ((ctx.nodes & 1023) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const origAlpha = alpha;
  const key = computeHash(board, turn, castling, ep);
  const ttEntry = ctx.tt.get(key);
  let ttMoveKey = -1;

  if (ttEntry) {
    ttMoveKey = ttEntry.bestMoveKey;
    if (ttEntry.depth >= depth && ply > 0) {
      if (ttEntry.flag === TTFlag.EXACT) return ttEntry.score;
      if (ttEntry.flag === TTFlag.LOWER && ttEntry.score >= beta) return ttEntry.score;
      if (ttEntry.flag === TTFlag.UPPER && ttEntry.score <= alpha) return ttEntry.score;
    }
  }

  const inCheck = isKingInCheck(board, turn);
  if (inCheck && ply < 10) depth++; // Check extension

  if (depth <= 0) {
    if (ctx.quiescenceDepth > 0) {
      return quiescence(board, turn, castling, ep, alpha, beta, ctx.quiescenceDepth, ctx);
    }
    return evaluateBoard(board, turn, ctx.advancedEval);
  }

  const moves = generateLegalMovesFromBoard(board, turn, castling, ep, false);
  if (moves.length === 0) {
    if (inCheck) return -MATE_SCORE + ply;
    return 0; // Stalemate
  }

  const killersAtPly = ctx.killers[ply] ?? [];
  moves.sort(
    (a, b) =>
      scoreMove(b, ttMoveKey, killersAtPly, ctx.history, turn) -
      scoreMove(a, ttMoveKey, killersAtPly, ctx.history, turn),
  );

  let bestScore = -INF;
  let bestMoveKey = encodeMoveKey(moves[0]);

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const { undo, nextEnPassant } = applyMoveInPlace(board, castling, ep, move);
    let score: number;

    // Principal Variation Search / mild Late Move Reductions on quiet late moves
    if (i >= 4 && depth >= 3 && !move.captured && !move.promotion && !inCheck) {
      score = -negamax(board, oppositeColor(turn), castling, nextEnPassant, depth - 2, ply + 1, -alpha - 1, -alpha, ctx);
      if (score > alpha && !ctx.aborted) {
        score = -negamax(board, oppositeColor(turn), castling, nextEnPassant, depth - 1, ply + 1, -beta, -alpha, ctx);
      }
    } else if (i > 0 && depth >= 2) {
      score = -negamax(board, oppositeColor(turn), castling, nextEnPassant, depth - 1, ply + 1, -alpha - 1, -alpha, ctx);
      if (score > alpha && score < beta && !ctx.aborted) {
        score = -negamax(board, oppositeColor(turn), castling, nextEnPassant, depth - 1, ply + 1, -beta, -alpha, ctx);
      }
    } else {
      score = -negamax(board, oppositeColor(turn), castling, nextEnPassant, depth - 1, ply + 1, -beta, -alpha, ctx);
    }

    undoMoveInPlace(board, castling, move, undo);
    if (ctx.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMoveKey = encodeMoveKey(move);
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      if (!move.captured) {
        if (!ctx.killers[ply]) ctx.killers[ply] = [];
        const mk = encodeMoveKey(move);
        if (ctx.killers[ply][0] !== mk) {
          ctx.killers[ply].unshift(mk);
          if (ctx.killers[ply].length > 2) ctx.killers[ply].pop();
        }
        const cIdx = turn === 'w' ? 0 : 1;
        ctx.history[cIdx * 4096 + (move.from << 6) + move.to] += depth * depth;
      }
      break;
    }
  }

  let flag: TTFlag = TTFlag.EXACT;
  if (bestScore <= origAlpha) flag = TTFlag.UPPER;
  else if (bestScore >= beta) flag = TTFlag.LOWER;

  if (ctx.tt.size < 250000) {
    ctx.tt.set(key, { key, depth, score: bestScore, flag, bestMoveKey });
  }

  return bestScore;
}

export interface SearchInput {
  board: (Piece | null)[];
  turn: Color;
  castling: CastlingRights;
  enPassantSquare: Square | null;
  uciHistory: string[];
  difficulty: DifficultyConfig;
  rng?: () => number;
}

export interface SearchResult {
  move: Move | null;
  score: number;
  depthReached: number;
  nodes: number;
}

export function findBestMove(input: SearchInput): SearchResult {
  const { turn, difficulty, uciHistory } = input;
  const rng = input.rng ?? Math.random;
  const board = cloneBoard(input.board);
  const castling: CastlingRights = { ...input.castling };
  const ep = input.enPassantSquare;

  const legalMoves = generateLegalMovesFromBoard(board, turn, castling, ep, false);
  if (legalMoves.length === 0) {
    return { move: null, score: 0, depthReached: 0, nodes: 0 };
  }
  if (legalMoves.length === 1) {
    return { move: legalMoves[0], score: 0, depthReached: 1, nodes: 1 };
  }

  // Opening book lookup for stronger levels
  if (difficulty.useOpeningBook && uciHistory.length < 6) {
    const bookKey = uciHistory.join(' ');
    const candidates = OPENING_BOOK[bookKey];
    if (candidates && candidates.length > 0) {
      const shuffled = [...candidates].sort(() => rng() - 0.5);
      for (const uci of shuffled) {
        const from = algebraicToSquare(uci.slice(0, 2));
        const to = algebraicToSquare(uci.slice(2, 4));
        const match = legalMoves.find((m) => m.from === from && m.to === to);
        if (match) {
          return { move: match, score: 15, depthReached: 0, nodes: 1 };
        }
      }
    }
  }

  const ctx: SearchContext = {
    deadline: Date.now() + difficulty.timeBudgetMs,
    aborted: false,
    nodes: 0,
    tt: new Map<number, TTEntry>(),
    killers: [],
    history: new Int32Array(2 * 4096),
    quiescenceDepth: difficulty.quiescenceDepth,
    advancedEval: difficulty.index >= 2,
  };

  let scoredMoves: { move: Move; score: number }[] = legalMoves.map((m) => ({
    move: m,
    score: 0,
  }));
  let depthReached = 0;

  // Iterative deepening up to difficulty.depth
  for (let d = 1; d <= difficulty.depth; d++) {
    const roundScores: { move: Move; score: number }[] = [];
    scoredMoves.sort((a, b) => b.score - a.score);

    for (let i = 0; i < scoredMoves.length; i++) {
      const move = scoredMoves[i].move;
      const { undo, nextEnPassant } = applyMoveInPlace(board, castling, ep, move);
      const val = -negamax(board, oppositeColor(turn), castling, nextEnPassant, d - 1, 1, -INF, INF, ctx);
      undoMoveInPlace(board, castling, move, undo);

      if (ctx.aborted) break;
      roundScores.push({ move, score: val });
    }

    if (ctx.aborted) break;

    scoredMoves = roundScores;
    depthReached = d;

    // Early exit if forced mate found
    const bestInRound = scoredMoves.reduce((acc, cur) => (cur.score > acc.score ? cur : acc), scoredMoves[0]);
    if (bestInRound.score >= MATE_SCORE - 10) {
      break;
    }
  }

  // Apply personality noise for lower difficulties
  if (difficulty.noiseCp > 0) {
    scoredMoves = scoredMoves.map((sm) => ({
      move: sm.move,
      score: sm.score + (rng() * 2 - 1) * difficulty.noiseCp,
    }));
  }

  scoredMoves.sort((a, b) => b.score - a.score);

  let chosen = scoredMoves[0];
  if (difficulty.blunderChance > 0 && scoredMoves.length > 2 && rng() < difficulty.blunderChance) {
    const maxPick = Math.min(scoredMoves.length, difficulty.topK + 2);
    const pickIdx = 1 + Math.floor(rng() * (maxPick - 1));
    chosen = scoredMoves[pickIdx];
  } else if (difficulty.topK > 1 && scoredMoves.length > 1) {
    const k = Math.min(difficulty.topK, scoredMoves.length);
    // Avoid randomly blundering away a forced mate
    if (scoredMoves[0].score < MATE_SCORE - 20) {
      const pickIdx = Math.floor(rng() * k);
      chosen = scoredMoves[pickIdx];
    }
  }

  // Ensure move coordinates are valid UCI format if debugging
  void squareToAlgebraic;

  return {
    move: chosen.move,
    score: chosen.score,
    depthReached,
    nodes: ctx.nodes,
  };
}
