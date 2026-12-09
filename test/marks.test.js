import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMarks, applyTool, History, initials, normalizeMarks } from '../js/marks.js';
import { squareToQuad } from '../js/warp.js';

test('a person can be pencilled into several squares', () => {
  let m = emptyMarks(3, 3);
  m = applyTool(m, 0, 0, 'pA');
  m = applyTool(m, 2, 1, 'pA');
  assert.deepEqual(m[0][0], ['pA']);
  assert.deepEqual(m[2][1], ['pA']);
});

test('several people can share a square, tapping again removes one', () => {
  let m = applyTool(emptyMarks(2, 2), 0, 0, 'pB');
  m = applyTool(m, 0, 0, 'pA');
  assert.deepEqual(m[0][0], ['pA', 'pB']);
  m = applyTool(m, 0, 0, 'pB');
  assert.deepEqual(m[0][0], ['pA']);
});

test('X replaces people, a person replaces X, erase clears', () => {
  let m = applyTool(applyTool(emptyMarks(2, 2), 1, 1, 'pA'), 1, 1, 'x');
  assert.deepEqual(m[1][1], ['x']);
  assert.deepEqual(applyTool(m, 1, 1, 'x')[1][1], []);
  assert.deepEqual(applyTool(m, 1, 1, 'pC')[1][1], ['pC']);
  assert.deepEqual(applyTool(applyTool(m, 1, 1, 'pC'), 1, 1, 'erase')[1][1], []);
});

test('old single-string saves are converted', () => {
  const m = normalizeMarks([['pA', ''], ['x', 'pB']], 2, 2);
  assert.deepEqual(m, [[['pA'], []], [['x'], ['pB']]]);
});

test('undo and redo', () => {
  const h = new History(emptyMarks(2, 2));
  h.set(applyTool(h.marks, 0, 0, 'x'));
  h.set(applyTool(h.marks, 0, 1, 'pA'));
  h.undo();
  assert.deepEqual(h.marks[0][1], []);
  assert.deepEqual(h.marks[0][0], ['x']);
  h.redo();
  assert.deepEqual(h.marks[0][1], ['pA']);
  h.undo(); h.undo();
  assert.deepEqual(h.marks[0][0], []);
  assert.equal(h.undo(), false);
  assert.equal(h.set(cloneish(h.marks)), false);
});
const cloneish = (m) => m.map((r) => r.map((c) => c.slice()));

test('initials', () => {
  assert.equal(initials('Anna de Vries'), 'AV');
  assert.equal(initials('A'), 'A');
});

test('square-to-quad maps corners exactly', () => {
  const q = [{ x: 10, y: 20 }, { x: 200, y: 5 }, { x: 220, y: 240 }, { x: 0, y: 210 }];
  const f = squareToQuad(q);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => {
    const p = f(u, v);
    assert.ok(Math.abs(p.x - q[i].x) < 1e-6 && Math.abs(p.y - q[i].y) < 1e-6);
  });
});
