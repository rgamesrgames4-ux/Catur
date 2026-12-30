import test from 'node:test';
import assert from 'node:assert/strict';
import {
  algebraicToSquare,
  createInitialGameState,
  createStateFromFen,
  getLegalMoves,
  getLegalMovesForSquare,
  isGameOver,
  makeMove,
  squareToAlgebraic,
  undoMoves,
} from './chessEngine';

test('initial position places White King on e1 and Black King on e8 with 20 legal moves', () => {
  const state = createInitialGameState();
  const moves = getLegalMoves(state);
  assert.equal(moves.length, 20);
  assert.equal(state.status, 'playing');
  assert.equal(state.turn, 'w');
  assert.equal(state.board[algebraicToSquare('e1')]?.type, 'k');
  assert.equal(state.board[algebraicToSquare('e1')]?.color, 'w');
  assert.equal(state.board[algebraicToSquare('f1')]?.type, 'b');
  assert.equal(state.board[algebraicToSquare('f1')]?.color, 'w');
  assert.equal(state.board[algebraicToSquare('e8')]?.type, 'k');
  assert.equal(state.board[algebraicToSquare('e8')]?.color, 'b');
  assert.equal(state.castling.wK, true);
  assert.equal(state.castling.wQ, true);
  assert.equal(state.castling.bK, true);
  assert.equal(state.castling.bQ, true);
});

test('en passant capture works correctly and removes the bypassed pawn', () => {
  let state = createInitialGameState();
  state = makeMove(state, { from: algebraicToSquare('e2'), to: algebraicToSquare('e4') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('a7'), to: algebraicToSquare('a6') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('e4'), to: algebraicToSquare('e5') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('d7'), to: algebraicToSquare('d5') })!.nextState;

  const epTargets = getLegalMovesForSquare(state, algebraicToSquare('e5')).map((m) =>
    squareToAlgebraic(m.to),
  );
  assert.ok(epTargets.includes('d6'), 'e5 pawn should be able to capture en passant on d6');

  const res = makeMove(state, { from: algebraicToSquare('e5'), to: algebraicToSquare('d6') });
  assert.ok(res);
  assert.equal(res.move.isEnPassant, true);
  assert.equal(res.nextState.board[algebraicToSquare('d5')], null);
  assert.equal(res.nextState.board[algebraicToSquare('d6')]?.type, 'p');
  assert.equal(res.nextState.capturedBlack.length, 1);
});

test('kingside castling works when path is clear and safe', () => {
  const state = createStateFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const kingMoves = getLegalMovesForSquare(state, algebraicToSquare('e1'));
  assert.ok(kingMoves.some((m) => m.isCastle === 'k' && squareToAlgebraic(m.to) === 'g1'));
  assert.ok(kingMoves.some((m) => m.isCastle === 'q' && squareToAlgebraic(m.to) === 'c1'));

  const res = makeMove(state, { from: algebraicToSquare('e1'), to: algebraicToSquare('g1') })!;
  assert.equal(res.nextState.board[algebraicToSquare('g1')]?.type, 'k');
  assert.equal(res.nextState.board[algebraicToSquare('f1')]?.type, 'r');
  assert.equal(res.nextState.board[algebraicToSquare('e1')], null);
  assert.equal(res.nextState.board[algebraicToSquare('h1')], null);
});

test('castling through check is illegal', () => {
  // Black rook on f8 attacks f1
  const state = createStateFromFen('5r2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const kingMoves = getLegalMovesForSquare(state, algebraicToSquare('e1'));
  assert.equal(kingMoves.some((m) => m.isCastle === 'k'), false);
  assert.equal(kingMoves.some((m) => m.isCastle === 'q'), true);
});

test('Fool\'s Mate triggers checkmate status and winner', () => {
  let state = createInitialGameState();
  state = makeMove(state, { from: algebraicToSquare('f2'), to: algebraicToSquare('f3') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('e7'), to: algebraicToSquare('e5') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('g2'), to: algebraicToSquare('g4') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('d8'), to: algebraicToSquare('h4') })!.nextState;

  assert.equal(state.status, 'checkmate');
  assert.equal(state.winner, 'b');
  assert.equal(isGameOver(state), true);
  assert.equal(state.history.at(-1)?.san, 'Qh4#');
});

test('stalemate is detected accurately', () => {
  const state = createStateFromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(state.status, 'stalemate');
  assert.equal(state.winner, null);
  assert.equal(isGameOver(state), true);
});

test('pawn promotion updates piece type and captures work', () => {
  const state = createStateFromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  const res = makeMove(state, {
    from: algebraicToSquare('a7'),
    to: algebraicToSquare('a8'),
    promotion: 'q',
  })!;
  assert.equal(res.nextState.board[algebraicToSquare('a8')]?.type, 'q');
  assert.equal(res.nextState.board[algebraicToSquare('a8')]?.color, 'w');
  assert.equal(res.nextState.status, 'check');
});

test('insufficient material draw detection', () => {
  const state = createStateFromFen('4k3/8/8/8/8/8/5N2/4K3 w - - 0 1');
  assert.equal(state.status, 'draw_insufficient');
});

test('undo restores exact board state, turn, and captured pieces', () => {
  let state = createInitialGameState();
  state = makeMove(state, { from: algebraicToSquare('e2'), to: algebraicToSquare('e4') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('d7'), to: algebraicToSquare('d5') })!.nextState;
  state = makeMove(state, { from: algebraicToSquare('e4'), to: algebraicToSquare('d5') })!.nextState;
  assert.equal(state.capturedBlack.length, 1);

  const undone = undoMoves(state, 2);
  assert.equal(undone.turn, 'b');
  assert.equal(undone.capturedBlack.length, 0);
  assert.equal(undone.board[algebraicToSquare('e4')]?.type, 'p');
  assert.equal(undone.board[algebraicToSquare('d7')]?.type, 'p');
  assert.equal(undone.history.length, 1);
});
