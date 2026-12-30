import test from 'node:test';
import assert from 'node:assert/strict';
import { algebraicToSquare, createInitialGameState, createStateFromFen } from './chessEngine';
import { explainMove } from './moveExplainer';

test('explains opening pawn move to center e4 clearly', () => {
  const state = createInitialGameState();
  const exp = explainMove(
    state,
    { from: algebraicToSquare('e2'), to: algebraicToSquare('e4'), piece: 'p' },
    'hint',
  );
  assert.equal(exp.pieceName, 'Pion');
  assert.equal(exp.fromAlg, 'e2');
  assert.equal(exp.toAlg, 'e4');
  assert.match(exp.whySquare, /pusat/i);
  assert.match(exp.whyPiece, /Pion/i);
});

test('explains knight development using Luncur-consistent Indonesian names', () => {
  const state = createInitialGameState();
  const exp = explainMove(
    state,
    { from: algebraicToSquare('g1'), to: algebraicToSquare('f3'), piece: 'n' },
    'enemy',
  );
  assert.equal(exp.pieceName, 'Kuda');
  assert.match(exp.whySquare, /Kuda|tengah/i);
  assert.match(exp.whyPiece, /Kuda/i);
});

test('explains capturing an undefended piece as free gain', () => {
  // White queen on d4 can capture undefended Black rook on d7 (Black king far on h8)
  const state = createStateFromFen('7k/3r4/8/8/3Q4/8/8/4K3 w - - 0 1');
  const exp = explainMove(
    state,
    { from: algebraicToSquare('d4'), to: algebraicToSquare('d7'), piece: 'q', captured: 'r' },
    'hint',
  );
  assert.match(exp.whySquare, /Benteng/i);
  assert.match(exp.whySquare, /tidak terjaga|gratis/i);
});

test('explains check and fork threat from enemy knight move with warning', () => {
  // Black knight jumps to c2 checking White king e1 and forking White rook a1
  const state = createStateFromFen('4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1');
  const exp = explainMove(
    state,
    { from: algebraicToSquare('d4'), to: algebraicToSquare('c2'), piece: 'n' },
    'enemy',
  );
  assert.equal(exp.isUrgent, true);
  assert.match(exp.whySquare, /garpuan|skak/i);
  assert.ok(exp.warning, 'enemy fork check should include a warning');
  assert.match(exp.warning!, /Benteng/i);
});

test('explains castling safety and rook activation', () => {
  const state = createStateFromFen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const exp = explainMove(
    state,
    { from: algebraicToSquare('e1'), to: algebraicToSquare('g1'), piece: 'k', isCastle: 'k' },
    'hint',
  );
  assert.match(exp.whySquare, /Rokade/i);
  assert.match(exp.whySquare, /Benteng/i);
});

test('uses Luncur label when explaining bishop moves', () => {
  const state = createStateFromFen('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1');
  const exp = explainMove(
    state,
    { from: algebraicToSquare('c1'), to: algebraicToSquare('f4'), piece: 'b' },
    'hint',
  );
  assert.equal(exp.pieceName, 'Luncur');
  assert.match(exp.whyPiece, /Luncur/i);
});

test('predicts where enemy piece wants to go next and what it targets', () => {
  // Black knight moves g8 -> f6 eyeing center e4 and attacking/preparing g4/d5 threats
  const state = createStateFromFen('4k1n1/8/8/8/4P3/8/8/R3K3 b - - 0 1');
  const exp = explainMove(
    state,
    { from: algebraicToSquare('g8'), to: algebraicToSquare('f6'), piece: 'n' },
    'enemy',
  );
  assert.ok(exp.enemyPlan, 'enemy move should include enemyPlan');
  assert.match(exp.enemyPlan!, /e4|Pion|Berikutnya|mengincar/i);
});

test('predicts next dangerous check/fork destination from enemy rook/queen', () => {
  // Black queen moves to d6, next turn can target d1/a3/etc. or check White king on e1
  const state = createStateFromFen('4k3/3q4/8/8/8/8/8/R3K3 b - - 0 1');
  const exp = explainMove(
    state,
    { from: algebraicToSquare('d7'), to: algebraicToSquare('d6'), piece: 'q' },
    'enemy',
  );
  assert.ok(exp.enemyPlan, 'enemy queen move should forecast next target');
  assert.match(exp.enemyPlan!, /Berikutnya|mengincar|skak|Benteng|Raja/i);
});
