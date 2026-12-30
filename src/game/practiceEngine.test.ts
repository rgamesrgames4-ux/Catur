import test from 'node:test';
import assert from 'node:assert/strict';
import { algebraicToSquare, getLegalMovesForSquare } from './chessEngine';
import { findBestMove } from './chessAI';
import { getDifficultyByIndex } from './types';
import {
  countPieces,
  createEmptyBoard,
  createPracticeGameState,
  createPracticeInitialBoard,
  forceTurnForSide,
  getSafePracticeMoves,
  makePracticeMove,
  movePieceFreely,
  placePieceOnBoard,
  removePieceFromBoard,
  resolvePracticeStartTurn,
} from './practiceEngine';

test('empty board starts with 0 pieces and supports free place, move, erase', () => {
  let board = createEmptyBoard();
  assert.equal(countPieces(board), 0);

  let nextId = 1;
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('e4'), 'r', 'b', nextId));
  assert.equal(countPieces(board), 1);
  assert.equal(countPieces(board, 'b'), 1);
  assert.equal(countPieces(board, 'w'), 0);

  board = movePieceFreely(board, algebraicToSquare('e4'), algebraicToSquare('d7'));
  assert.equal(board[algebraicToSquare('e4')], null);
  assert.equal(board[algebraicToSquare('d7')]?.type, 'r');

  board = removePieceFromBoard(board, algebraicToSquare('d7'));
  assert.equal(countPieces(board), 0);
});

test('placing a second King of the same color replaces the previous King', () => {
  let board = createEmptyBoard();
  let nextId = 1;
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('e1'), 'k', 'w', nextId));
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('g1'), 'k', 'w', nextId));
  assert.equal(board[algebraicToSquare('e1')], null);
  assert.equal(board[algebraicToSquare('g1')]?.type, 'k');
  assert.equal(countPieces(board, 'w'), 1);
});

test('AI moves immediately even when ONLY 1 Black piece exists on the board', () => {
  let board = createEmptyBoard();
  ({ board } = placePieceOnBoard(board, algebraicToSquare('d5'), 'r', 'b', 1));

  // Player chose White (0 pieces) -> resolver auto-hands turn to Black AI so it moves immediately
  const startTurn = resolvePracticeStartTurn(board, 'w', 'w');
  assert.equal(startTurn, 'b');

  const state = createPracticeGameState(board, startTurn);
  assert.equal(state.status, 'playing');

  const aiResult = findBestMove({
    board: state.board,
    turn: state.turn,
    castling: state.castling,
    enPassantSquare: state.enPassantSquare,
    uciHistory: [],
    difficulty: getDifficultyByIndex(1),
    rng: () => 0.1,
  });

  assert.ok(aiResult.move, 'AI must find a move even with 1 piece and no kings');
  const played = makePracticeMove(state, aiResult.move);
  assert.ok(played);
  assert.equal(played.nextState.status, 'playing');
  assert.equal(played.nextState.history.length, 1);
});

test('2-piece custom drill without kings allows player move and instant AI reply', () => {
  let board = createEmptyBoard();
  let nextId = 1;
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('e2'), 'p', 'w', nextId));
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('e7'), 'n', 'b', nextId));

  const state = createPracticeGameState(board, 'w');
  assert.equal(state.status, 'playing');

  const whiteMoves = getLegalMovesForSquare(state, algebraicToSquare('e2'));
  assert.ok(whiteMoves.length >= 2);

  const afterWhite = makePracticeMove(state, {
    from: algebraicToSquare('e2'),
    to: algebraicToSquare('e4'),
  });
  assert.ok(afterWhite);
  assert.equal(afterWhite.nextState.status, 'playing');
  assert.equal(afterWhite.nextState.turn, 'b');

  const aiMoves = getSafePracticeMoves(afterWhite.nextState, 'b');
  assert.ok(aiMoves.length > 0);
  const aiRes = findBestMove({
    board: afterWhite.nextState.board,
    turn: 'b',
    castling: afterWhite.nextState.castling,
    enPassantSquare: afterWhite.nextState.enPassantSquare,
    uciHistory: [],
    difficulty: getDifficultyByIndex(2),
  });
  assert.ok(aiRes.move);
  const afterBlack = makePracticeMove(afterWhite.nextState, aiRes.move);
  assert.ok(afterBlack);
  assert.equal(afterBlack.nextState.status, 'playing');
});

test('3-piece drill with Kings does NOT prematurely end as draw_insufficient', () => {
  let board = createEmptyBoard();
  let nextId = 1;
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('e1'), 'k', 'w', nextId));
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('d2'), 'n', 'w', nextId));
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('e8'), 'k', 'b', nextId));

  const state = createPracticeGameState(board, 'w');
  assert.equal(state.status, 'playing');
});

test('initial practice board infers full castling rights correctly', () => {
  const board = createPracticeInitialBoard();
  const state = createPracticeGameState(board, 'w');
  assert.equal(countPieces(board), 32);
  assert.equal(state.castling.wK, true);
  assert.equal(state.castling.wQ, true);
  assert.equal(state.castling.bK, true);
  assert.equal(state.castling.bQ, true);
});

test('forceTurnForSide switches turn cleanly without losing pieces', () => {
  let board = createEmptyBoard();
  ({ board } = placePieceOnBoard(board, algebraicToSquare('h1'), 'q', 'b', 1));
  const state = createPracticeGameState(board, 'w');
  const forced = forceTurnForSide(state, 'b');
  assert.equal(forced.turn, 'b');
  assert.equal(countPieces(forced.board), 1);
  assert.equal(forced.status, 'playing');
});

test('checkmate is still detected when real Kings are trapped on board', () => {
  let board = createEmptyBoard();
  let nextId = 1;
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('h8'), 'k', 'b', nextId));
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('g7'), 'q', 'w', nextId));
  ({ board, nextId } = placePieceOnBoard(board, algebraicToSquare('g6'), 'k', 'w', nextId));

  const state = createPracticeGameState(board, 'b');
  assert.equal(state.status, 'checkmate');
  assert.equal(state.winner, 'w');
});
