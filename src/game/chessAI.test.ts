import test from 'node:test';
import assert from 'node:assert/strict';
import { findBestMove } from './chessAI';
import {
  algebraicToSquare,
  createInitialGameState,
  createStateFromFen,
  getLegalMoves,
  squareToAlgebraic,
} from './chessEngine';
import { DIFFICULTY_LEVELS, getDifficultyById } from './types';

test('difficulty levels are ordered Easy -> Medium -> Hard -> Expert -> Advance', () => {
  assert.deepEqual(
    DIFFICULTY_LEVELS.map((d) => d.label),
    ['Easy', 'Medium', 'Hard', 'Expert', 'Advance'],
  );
  assert.ok(DIFFICULTY_LEVELS[0].elo < DIFFICULTY_LEVELS[4].elo);
});

test('every difficulty level returns a legal move from initial position', () => {
  const state = createInitialGameState();
  const legal = getLegalMoves(state);
  const legalKeys = new Set(legal.map((m) => `${m.from}-${m.to}-${m.promotion ?? ''}`));

  for (const level of DIFFICULTY_LEVELS) {
    const result = findBestMove({
      board: state.board,
      turn: state.turn,
      castling: state.castling,
      enPassantSquare: state.enPassantSquare,
      uciHistory: [],
      difficulty: level,
      rng: () => 0.5,
    });
    assert.ok(result.move, `${level.label} should return a move`);
    const key = `${result.move.from}-${result.move.to}-${result.move.promotion ?? ''}`;
    assert.ok(legalKeys.has(key), `${level.label} returned illegal move ${key}`);
  }
});

test('Hard, Expert, and Advance all find immediate mate-in-1', () => {
  // White queen on f7 can mate on g7 or h7... let's use classic Back Rank mate: Ra8#
  const state = createStateFromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');

  for (const id of ['hard', 'expert', 'advance'] as const) {
    const result = findBestMove({
      board: state.board,
      turn: state.turn,
      castling: state.castling,
      enPassantSquare: state.enPassantSquare,
      uciHistory: ['e2e4', 'e7e5', 'd2d4', 'd7d5', 'g1f3', 'b8c6'],
      difficulty: getDifficultyById(id),
      rng: () => 0.5,
    });
    assert.ok(result.move);
    assert.equal(squareToAlgebraic(result.move.from), 'a1', `${id} should move rook from a1`);
    assert.equal(squareToAlgebraic(result.move.to), 'a8', `${id} should deliver Ra8#`);
  }
});

test('Expert captures hanging undefended Black queen', () => {
  const state = createStateFromFen('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1');
  const result = findBestMove({
    board: state.board,
    turn: state.turn,
    castling: state.castling,
    enPassantSquare: state.enPassantSquare,
    uciHistory: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'd7d5'],
    difficulty: getDifficultyById('expert'),
    rng: () => 0.5,
  });
  assert.ok(result.move);
  assert.equal(result.move.from, algebraicToSquare('d2'));
  assert.equal(result.move.to, algebraicToSquare('d5'));
  assert.equal(result.move.captured, 'q');
});
