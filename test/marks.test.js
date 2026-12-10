import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMarks, applyTool, History, initials, normalizeMarks, sameMarks } from '../js/marks.js';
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

test('confirm fills row and column with X and removes the person elsewhere', () => {
  let m = emptyMarks(3, 3);
  m = applyTool(m, 2, 2, 'pA'); // pencil mark elsewhere
  m = applyTool(m, 0, 2, 'pB'); // someone in the same column
  m = applyTool(m, 1, 1, 'pA');
  m = applyTool(m, 1, 1, 'confirm');
  assert.deepEqual(m[1][1], ['=pA']);
  assert.deepEqual(m[1][0], ['x']);
  assert.deepEqual(m[1][2], ['x']);
  assert.deepEqual(m[0][1], ['x']);
  assert.deepEqual(m[2][1], ['x']);
  assert.deepEqual(m[2][2], []); // A's other pencil mark is gone
  assert.deepEqual(m[0][2], ['pB']); // untouched, not in row or column
  assert.deepEqual(m[0][0], []);
});

test('confirm needs exactly one person; confirmed squares are locked', () => {
  let m = applyTool(applyTool(emptyMarks(2, 2), 0, 0, 'pA'), 0, 0, 'pB');
  assert.ok(sameMarks(applyTool(m, 0, 0, 'confirm'), m));
  assert.ok(sameMarks(applyTool(emptyMarks(2, 2), 0, 0, 'confirm'), emptyMarks(2, 2)));
  m = applyTool(applyTool(emptyMarks(2, 2), 0, 0, 'pA'), 0, 0, 'confirm');
  assert.deepEqual(applyTool(m, 0, 0, 'pB')[0][0], ['=pA']);
  assert.deepEqual(applyTool(m, 0, 0, 'x')[0][0], ['=pA']);
  assert.deepEqual(applyTool(m, 0, 0, 'confirm')[0][0], ['pA']);
  assert.deepEqual(applyTool(m, 0, 0, 'erase')[0][0], []);
});

test('a second confirm does not overwrite an earlier confirmed person', () => {
  let m = applyTool(applyTool(emptyMarks(3, 3), 0, 0, 'pA'), 0, 0, 'confirm');
  m = applyTool(m, 1, 1, 'erase'); // pretend this square was freed
  m = applyTool(applyTool(m, 0, 0, 'erase'), 0, 0, 'pA');
  m = applyTool(m, 0, 0, 'confirm');
  m = applyTool(m, 2, 0, 'erase');
  m = applyTool(applyTool(applyTool(m, 0, 2, 'erase'), 0, 2, 'pB'), 0, 2, 'confirm');
  assert.deepEqual(m[0][0], ['=pA']);
  assert.deepEqual(m[0][2], ['=pB']);
});
