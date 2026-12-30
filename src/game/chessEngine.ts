import {
  CastlingRights,
  Color,
  GameState,
  GameStatus,
  Move,
  Piece,
  PIECE_VALUES,
  PieceType,
  Square,
} from './types';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

export function squareToRowCol(sq: Square): { row: number; col: number } {
  return { row: sq >> 3, col: sq & 7 };
}

export function rowColToSquare(row: number, col: number): Square {
  return (row << 3) | col;
}

export function squareToAlgebraic(sq: Square): string {
  const { row, col } = squareToRowCol(sq);
  return `${FILES[col]}${RANKS[row]}`;
}

export function algebraicToSquare(alg: string): Square {
  const col = alg.charCodeAt(0) - 97;
  const rank = parseInt(alg[1], 10);
  const row = 8 - rank;
  return rowColToSquare(row, col);
}

export function cloneBoard(board: (Piece | null)[]): (Piece | null)[] {
  return board.map((p) => (p ? { ...p } : null));
}

export function createStateFromFen(fen: string = INITIAL_FEN): GameState {
  const parts = fen.trim().split(/\s+/);
  const boardPart = parts[0];
  const turnPart = (parts[1] as Color) || 'w';
  const castlingPart = parts[2] || '-';
  const epPart = parts[3] || '-';
  const halfMoveClock = parseInt(parts[4] || '0', 10) || 0;
  const fullMoveNumber = parseInt(parts[5] || '1', 10) || 1;

  const board: (Piece | null)[] = new Array(64).fill(null);
  let nextId = 1;
  let row = 0;
  let col = 0;
  for (let i = 0; i < boardPart.length; i++) {
    const ch = boardPart[i];
    if (ch === '/') {
      row++;
      col = 0;
    } else if (ch >= '1' && ch <= '8') {
      col += parseInt(ch, 10);
    } else {
      const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      const type = ch.toLowerCase() as PieceType;
      board[rowColToSquare(row, col)] = { type, color, id: nextId++ };
      col++;
    }
  }

  const castling: CastlingRights = {
    wK: castlingPart.includes('K'),
    wQ: castlingPart.includes('Q'),
    bK: castlingPart.includes('k'),
    bQ: castlingPart.includes('q'),
  };

  const enPassantSquare = epPart !== '-' && epPart.length === 2 ? algebraicToSquare(epPart) : null;

  const state: GameState = {
    board,
    turn: turnPart,
    castling,
    enPassantSquare,
    halfMoveClock,
    fullMoveNumber,
    capturedWhite: [],
    capturedBlack: [],
    positionCounts: new Map<string, number>(),
    history: [],
    lastMove: null,
    status: 'playing',
    winner: null,
    undoStack: [],
  };

  const key = getPositionKey(state);
  state.positionCounts.set(key, 1);
  updateStatus(state);
  return state;
}

export function createInitialGameState(): GameState {
  return createStateFromFen(INITIAL_FEN);
}

/** Key used for threefold repetition (piece placement + turn + castling + ep square). */
export function getPositionKey(state: Pick<GameState, 'board' | 'turn' | 'castling' | 'enPassantSquare'>): string {
  let key = '';
  for (let row = 0; row < 8; row++) {
    let empty = 0;
    for (let col = 0; col < 8; col++) {
      const p = state.board[(row << 3) | col];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          key += empty;
          empty = 0;
        }
        key += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) key += empty;
    if (row < 7) key += '/';
  }
  const c =
    (state.castling.wK ? 'K' : '') +
    (state.castling.wQ ? 'Q' : '') +
    (state.castling.bK ? 'k' : '') +
    (state.castling.bQ ? 'q' : '');
  const ep = state.enPassantSquare !== null ? squareToAlgebraic(state.enPassantSquare) : '-';
  return `${key} ${state.turn} ${c || '-'} ${ep}`;
}

export function stateToFen(state: GameState): string {
  return `${getPositionKey(state)} ${state.halfMoveClock} ${state.fullMoveNumber}`;
}

export function findKingSquare(board: (Piece | null)[], color: Color): Square {
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.color === color && p.type === 'k') return sq;
  }
  return -1;
}

const KNIGHT_OFFSETS: readonly [number, number][] = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const BISHOP_DIRS: readonly [number, number][] = [
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

const ROOK_DIRS: readonly [number, number][] = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];

const KING_OFFSETS: readonly [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

export function isSquareAttacked(
  board: (Piece | null)[],
  targetSq: Square,
  byColor: Color,
): boolean {
  const row = targetSq >> 3;
  const col = targetSq & 7;

  // Pawn attacks
  const pawnRow = byColor === 'w' ? row + 1 : row - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    if (col > 0) {
      const p = board[(pawnRow << 3) | (col - 1)];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
    if (col < 7) {
      const p = board[(pawnRow << 3) | (col + 1)];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knight attacks
  for (let i = 0; i < 8; i++) {
    const nr = row + KNIGHT_OFFSETS[i][0];
    const nc = col + KNIGHT_OFFSETS[i][1];
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[(nr << 3) | nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let i = 0; i < 8; i++) {
    const kr = row + KING_OFFSETS[i][0];
    const kc = col + KING_OFFSETS[i][1];
    if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
      const p = board[(kr << 3) | kc];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
  }

  // Diagonal sliders (bishop/queen)
  for (let i = 0; i < 4; i++) {
    const dr = BISHOP_DIRS[i][0];
    const dc = BISHOP_DIRS[i][1];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[(r << 3) | c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Straight sliders (rook/queen)
  for (let i = 0; i < 4; i++) {
    const dr = ROOK_DIRS[i][0];
    const dc = ROOK_DIRS[i][1];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[(r << 3) | c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isKingInCheck(board: (Piece | null)[], color: Color): boolean {
  const kingSq = findKingSquare(board, color);
  if (kingSq === -1) return false;
  return isSquareAttacked(board, kingSq, oppositeColor(color));
}

function generatePseudoLegalMovesForSquare(
  board: (Piece | null)[],
  castling: CastlingRights,
  enPassantSquare: Square | null,
  from: Square,
  out: Move[],
  capturesOnly = false,
): void {
  const piece = board[from];
  if (!piece) return;

  const { type, color } = piece;
  const enemy = oppositeColor(color);
  const row = from >> 3;
  const col = from & 7;

  if (type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;
    const nextRow = row + dir;

    if (nextRow >= 0 && nextRow < 8) {
      // Forward pushes
      const oneStep = (nextRow << 3) | col;
      if (!board[oneStep]) {
        if (nextRow === promoRow) {
          const promos: PieceType[] = ['q', 'r', 'b', 'n'];
          for (const promotion of promos) {
            out.push({ from, to: oneStep, piece: 'p', promotion });
          }
        } else if (!capturesOnly) {
          out.push({ from, to: oneStep, piece: 'p' });
          if (row === startRow) {
            const twoRow = row + dir * 2;
            const twoStep = (twoRow << 3) | col;
            if (!board[twoStep]) {
              out.push({ from, to: twoStep, piece: 'p' });
            }
          }
        }
      }

      // Captures & en passant
      for (const dc of [-1, 1]) {
        const nc = col + dc;
        if (nc < 0 || nc >= 8) continue;
        const targetSq = (nextRow << 3) | nc;
        const targetPiece = board[targetSq];
        if (targetPiece && targetPiece.color === enemy) {
          if (nextRow === promoRow) {
            const promos: PieceType[] = ['q', 'r', 'b', 'n'];
            for (const promotion of promos) {
              out.push({ from, to: targetSq, piece: 'p', captured: targetPiece.type, promotion });
            }
          } else {
            out.push({ from, to: targetSq, piece: 'p', captured: targetPiece.type });
          }
        } else if (enPassantSquare !== null && targetSq === enPassantSquare) {
          out.push({ from, to: targetSq, piece: 'p', captured: 'p', isEnPassant: true });
        }
      }
    }
    return;
  }

  if (type === 'n') {
    for (let i = 0; i < 8; i++) {
      const nr = row + KNIGHT_OFFSETS[i][0];
      const nc = col + KNIGHT_OFFSETS[i][1];
      if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
      const to = (nr << 3) | nc;
      const target = board[to];
      if (!target) {
        if (!capturesOnly) out.push({ from, to, piece: 'n' });
      } else if (target.color === enemy) {
        out.push({ from, to, piece: 'n', captured: target.type });
      }
    }
    return;
  }

  if (type === 'b' || type === 'r' || type === 'q') {
    const dirs =
      type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
    for (let i = 0; i < dirs.length; i++) {
      const dr = dirs[i][0];
      const dc = dirs[i][1];
      let r = row + dr;
      let c = col + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) {
        const to = (r << 3) | c;
        const target = board[to];
        if (!target) {
          if (!capturesOnly) out.push({ from, to, piece: type });
        } else {
          if (target.color === enemy) {
            out.push({ from, to, piece: type, captured: target.type });
          }
          break;
        }
        r += dr;
        c += dc;
      }
    }
    return;
  }

  // King
  for (let i = 0; i < 8; i++) {
    const kr = row + KING_OFFSETS[i][0];
    const kc = col + KING_OFFSETS[i][1];
    if (kr < 0 || kr >= 8 || kc < 0 || kc >= 8) continue;
    const to = (kr << 3) | kc;
    const target = board[to];
    if (!target) {
      if (!capturesOnly) out.push({ from, to, piece: 'k' });
    } else if (target.color === enemy) {
      out.push({ from, to, piece: 'k', captured: target.type });
    }
  }

  // Castling
  if (!capturesOnly && !isSquareAttacked(board, from, enemy)) {
    if (color === 'w' && from === 60) {
      if (
        castling.wK &&
        !board[61] &&
        !board[62] &&
        board[63]?.type === 'r' &&
        board[63]?.color === 'w' &&
        !isSquareAttacked(board, 61, 'b') &&
        !isSquareAttacked(board, 62, 'b')
      ) {
        out.push({ from: 60, to: 62, piece: 'k', isCastle: 'k' });
      }
      if (
        castling.wQ &&
        !board[59] &&
        !board[58] &&
        !board[57] &&
        board[56]?.type === 'r' &&
        board[56]?.color === 'w' &&
        !isSquareAttacked(board, 59, 'b') &&
        !isSquareAttacked(board, 58, 'b')
      ) {
        out.push({ from: 60, to: 58, piece: 'k', isCastle: 'q' });
      }
    } else if (color === 'b' && from === 4) {
      if (
        castling.bK &&
        !board[5] &&
        !board[6] &&
        board[7]?.type === 'r' &&
        board[7]?.color === 'b' &&
        !isSquareAttacked(board, 5, 'w') &&
        !isSquareAttacked(board, 6, 'w')
      ) {
        out.push({ from: 4, to: 6, piece: 'k', isCastle: 'k' });
      }
      if (
        castling.bQ &&
        !board[3] &&
        !board[2] &&
        !board[1] &&
        board[0]?.type === 'r' &&
        board[0]?.color === 'b' &&
        !isSquareAttacked(board, 3, 'w') &&
        !isSquareAttacked(board, 2, 'w')
      ) {
        out.push({ from: 4, to: 2, piece: 'k', isCastle: 'q' });
      }
    }
  }
}

export interface RawMoveUndo {
  movedPiece: Piece;
  capturedPiece: Piece | null;
  capturedSquare: Square;
  prevCastling: CastlingRights;
  prevEnPassant: Square | null;
}

/** Fast in-place apply for search engines (no history/SAN allocation). */
export function applyMoveInPlace(
  board: (Piece | null)[],
  castling: CastlingRights,
  enPassantSquare: Square | null,
  move: Move,
): { undo: RawMoveUndo; nextEnPassant: Square | null } {
  const movedPiece = board[move.from]!;
  let capturedSquare = move.to;
  let capturedPiece = board[move.to];

  const prevCastling: CastlingRights = { ...castling };
  const prevEnPassant = enPassantSquare;

  board[move.from] = null;

  if (move.isEnPassant) {
    capturedSquare = movedPiece.color === 'w' ? move.to + 8 : move.to - 8;
    capturedPiece = board[capturedSquare];
    board[capturedSquare] = null;
  }

  if (move.promotion) {
    board[move.to] = { type: move.promotion, color: movedPiece.color, id: movedPiece.id };
  } else {
    board[move.to] = movedPiece;
  }

  if (move.isCastle === 'k') {
    if (movedPiece.color === 'w') {
      board[61] = board[63];
      board[63] = null;
    } else {
      board[5] = board[7];
      board[7] = null;
    }
  } else if (move.isCastle === 'q') {
    if (movedPiece.color === 'w') {
      board[59] = board[56];
      board[56] = null;
    } else {
      board[3] = board[0];
      board[0] = null;
    }
  }

  // Update castling rights
  if (movedPiece.type === 'k') {
    if (movedPiece.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (move.from === 63 || move.to === 63) castling.wK = false;
  if (move.from === 56 || move.to === 56) castling.wQ = false;
  if (move.from === 7 || move.to === 7) castling.bK = false;
  if (move.from === 0 || move.to === 0) castling.bQ = false;

  // Next en passant square
  let nextEnPassant: Square | null = null;
  if (movedPiece.type === 'p' && Math.abs(move.to - move.from) === 16) {
    nextEnPassant = (move.from + move.to) >> 1;
  }

  return {
    undo: {
      movedPiece,
      capturedPiece,
      capturedSquare,
      prevCastling,
      prevEnPassant,
    },
    nextEnPassant,
  };
}

export function undoMoveInPlace(
  board: (Piece | null)[],
  castling: CastlingRights,
  move: Move,
  undo: RawMoveUndo,
): void {
  board[move.from] = undo.movedPiece;
  if (move.isEnPassant) {
    board[move.to] = null;
    board[undo.capturedSquare] = undo.capturedPiece;
  } else {
    board[move.to] = undo.capturedPiece;
  }

  if (move.isCastle === 'k') {
    if (undo.movedPiece.color === 'w') {
      board[63] = board[61];
      board[61] = null;
    } else {
      board[7] = board[5];
      board[5] = null;
    }
  } else if (move.isCastle === 'q') {
    if (undo.movedPiece.color === 'w') {
      board[56] = board[59];
      board[59] = null;
    } else {
      board[0] = board[3];
      board[3] = null;
    }
  }

  castling.wK = undo.prevCastling.wK;
  castling.wQ = undo.prevCastling.wQ;
  castling.bK = undo.prevCastling.bK;
  castling.bQ = undo.prevCastling.bQ;
}

export function generateLegalMovesFromBoard(
  board: (Piece | null)[],
  turn: Color,
  castling: CastlingRights,
  enPassantSquare: Square | null,
  capturesOnly = false,
): Move[] {
  const pseudo: Move[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.color === turn) {
      generatePseudoLegalMovesForSquare(board, castling, enPassantSquare, sq, pseudo, capturesOnly);
    }
  }

  const legal: Move[] = [];
  for (let i = 0; i < pseudo.length; i++) {
    const move = pseudo[i];
    const { undo } = applyMoveInPlace(board, castling, enPassantSquare, move);
    if (!isKingInCheck(board, turn)) {
      legal.push(move);
    }
    undoMoveInPlace(board, castling, move, undo);
  }
  return legal;
}

export function getLegalMoves(state: GameState): Move[] {
  return generateLegalMovesFromBoard(
    state.board,
    state.turn,
    state.castling,
    state.enPassantSquare,
  );
}

export function getLegalMovesForSquare(state: GameState, from: Square): Move[] {
  const piece = state.board[from];
  if (!piece || piece.color !== state.turn) return [];
  const pseudo: Move[] = [];
  generatePseudoLegalMovesForSquare(state.board, state.castling, state.enPassantSquare, from, pseudo);
  const legal: Move[] = [];
  for (let i = 0; i < pseudo.length; i++) {
    const move = pseudo[i];
    const { undo } = applyMoveInPlace(state.board, state.castling, state.enPassantSquare, move);
    if (!isKingInCheck(state.board, state.turn)) {
      legal.push(move);
    }
    undoMoveInPlace(state.board, state.castling, move, undo);
  }
  return legal;
}

export function isInsufficientMaterial(board: (Piece | null)[]): boolean {
  const whitePieces: { type: PieceType; sq: Square }[] = [];
  const blackPieces: { type: PieceType; sq: Square }[] = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.type === 'k') continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
    if (p.color === 'w') whitePieces.push({ type: p.type, sq });
    else blackPieces.push({ type: p.type, sq });
  }

  // K vs K
  if (whitePieces.length === 0 && blackPieces.length === 0) return true;
  // K+B vs K or K+N vs K
  if (whitePieces.length + blackPieces.length === 1) return true;
  // K+B vs K+B on same square color
  if (
    whitePieces.length === 1 &&
    blackPieces.length === 1 &&
    whitePieces[0].type === 'b' &&
    blackPieces[0].type === 'b'
  ) {
    const wSqColor = ((whitePieces[0].sq >> 3) + (whitePieces[0].sq & 7)) & 1;
    const bSqColor = ((blackPieces[0].sq >> 3) + (blackPieces[0].sq & 7)) & 1;
    return wSqColor === bSqColor;
  }

  return false;
}

function buildSan(stateBefore: GameState, move: Move, legalMoves: Move[]): string {
  if (move.isCastle === 'k') return 'O-O';
  if (move.isCastle === 'q') return 'O-O-O';

  let san = '';
  const isCapture = Boolean(move.captured);
  if (move.piece === 'p') {
    if (isCapture) {
      san += FILES[move.from & 7];
    }
  } else {
    san += move.piece.toUpperCase();
    // Disambiguation
    const peers = legalMoves.filter(
      (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from,
    );
    if (peers.length > 0) {
      const sameFile = peers.some((m) => (m.from & 7) === (move.from & 7));
      const sameRank = peers.some((m) => (m.from >> 3) === (move.from >> 3));
      if (!sameFile) {
        san += FILES[move.from & 7];
      } else if (!sameRank) {
        san += RANKS[move.from >> 3];
      } else {
        san += squareToAlgebraic(move.from);
      }
    }
  }

  if (isCapture) san += 'x';
  san += squareToAlgebraic(move.to);
  if (move.promotion) san += `=${move.promotion.toUpperCase()}`;

  // Check / checkmate suffix
  const nextBoard = cloneBoard(stateBefore.board);
  const nextCastling = { ...stateBefore.castling };
  const { nextEnPassant } = applyMoveInPlace(nextBoard, nextCastling, stateBefore.enPassantSquare, move);
  const opp = oppositeColor(stateBefore.turn);
  if (isKingInCheck(nextBoard, opp)) {
    const oppMoves = generateLegalMovesFromBoard(nextBoard, opp, nextCastling, nextEnPassant);
    san += oppMoves.length === 0 ? '#' : '+';
  }

  return san;
}

function updateStatus(state: GameState): void {
  const legal = getLegalMoves(state);
  const inCheck = isKingInCheck(state.board, state.turn);

  let status: GameStatus = 'playing';
  let winner: Color | null = null;

  if (legal.length === 0) {
    if (inCheck) {
      status = 'checkmate';
      winner = oppositeColor(state.turn);
    } else {
      status = 'stalemate';
    }
  } else if (isInsufficientMaterial(state.board)) {
    status = 'draw_insufficient';
  } else if (state.halfMoveClock >= 100) {
    status = 'draw_fifty';
  } else {
    const key = getPositionKey(state);
    if ((state.positionCounts.get(key) ?? 0) >= 3) {
      status = 'draw_repetition';
    } else if (inCheck) {
      status = 'check';
    }
  }

  state.status = status;
  state.winner = winner;
}

export function isGameOver(state: GameState): boolean {
  return state.status !== 'playing' && state.status !== 'check';
}

export function makeMove(state: GameState, requestedMove: { from: Square; to: Square; promotion?: PieceType }): {
  nextState: GameState;
  move: Move;
  captured: Piece | null;
} | null {
  const legalMoves = getLegalMoves(state);
  const match = legalMoves.find(
    (m) =>
      m.from === requestedMove.from &&
      m.to === requestedMove.to &&
      (!m.promotion || m.promotion === (requestedMove.promotion ?? 'q')),
  );
  if (!match) return null;

  const san = buildSan(state, match, legalMoves);

  const undoEntry = {
    board: cloneBoard(state.board),
    turn: state.turn,
    castling: { ...state.castling },
    enPassantSquare: state.enPassantSquare,
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    capturedWhite: state.capturedWhite.map((p) => ({ ...p })),
    capturedBlack: state.capturedBlack.map((p) => ({ ...p })),
    positionCounts: new Map(state.positionCounts),
    history: [...state.history],
    lastMove: state.lastMove ? { ...state.lastMove } : null,
  };

  const nextBoard = cloneBoard(state.board);
  const nextCastling = { ...state.castling };
  const { undo, nextEnPassant } = applyMoveInPlace(nextBoard, nextCastling, state.enPassantSquare, match);

  const nextCapturedWhite = [...state.capturedWhite];
  const nextCapturedBlack = [...state.capturedBlack];
  if (undo.capturedPiece) {
    if (undo.capturedPiece.color === 'w') nextCapturedWhite.push({ ...undo.capturedPiece });
    else nextCapturedBlack.push({ ...undo.capturedPiece });
  }

  const nextState: GameState = {
    board: nextBoard,
    turn: oppositeColor(state.turn),
    castling: nextCastling,
    enPassantSquare: nextEnPassant,
    halfMoveClock: match.piece === 'p' || match.captured ? 0 : state.halfMoveClock + 1,
    fullMoveNumber: state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber,
    capturedWhite: nextCapturedWhite,
    capturedBlack: nextCapturedBlack,
    positionCounts: new Map(state.positionCounts),
    history: [...state.history],
    lastMove: { ...match },
    status: 'playing',
    winner: null,
    undoStack: [...state.undoStack, undoEntry],
  };

  const key = getPositionKey(nextState);
  nextState.positionCounts.set(key, (nextState.positionCounts.get(key) ?? 0) + 1);
  nextState.history.push({ move: { ...match }, san, color: state.turn, fen: stateToFen(nextState) });
  updateStatus(nextState);

  return { nextState, move: match, captured: undo.capturedPiece };
}

export function undoMoves(state: GameState, count = 1): GameState {
  if (state.undoStack.length === 0 || count <= 0) return state;
  const steps = Math.min(count, state.undoStack.length);
  const targetIndex = state.undoStack.length - steps;
  const entry = state.undoStack[targetIndex];
  const nextState: GameState = {
    board: cloneBoard(entry.board),
    turn: entry.turn,
    castling: { ...entry.castling },
    enPassantSquare: entry.enPassantSquare,
    halfMoveClock: entry.halfMoveClock,
    fullMoveNumber: entry.fullMoveNumber,
    capturedWhite: entry.capturedWhite.map((p) => ({ ...p })),
    capturedBlack: entry.capturedBlack.map((p) => ({ ...p })),
    positionCounts: new Map(entry.positionCounts),
    history: [...entry.history],
    lastMove: entry.lastMove ? { ...entry.lastMove } : null,
    status: 'playing',
    winner: null,
    undoStack: state.undoStack.slice(0, targetIndex),
  };
  updateStatus(nextState);
  return nextState;
}

export function getMaterialScore(board: (Piece | null)[]): { white: number; black: number; diff: number } {
  let white = 0;
  let black = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const v = PIECE_VALUES[p.type];
    if (p.color === 'w') white += v;
    else black += v;
  }
  return { white, black, diff: white - black };
}
