import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyMarks, applyTool, History, initials } from '../js/marks.js';
import { squareToQuad } from '../js/warp.js';

test('a person can be pencilled into several squares', () => {
  let m = emptyMarks(3, 3);
  m = applyTool(m, 0, 0, 'p1');
  m = applyTool(m, 2, 1, 'p1');
  assert.equal(m[0][0], 'p1');
  assert.equal(m[2][1], 'p1');
});

test('tapping the same mark twice clears it; erase clears anything', () => {
  let m = applyTool(emptyMarks(2, 2), 1, 1, 'x');
  assert.equal(m[1][1], 'x');
  assert.equal(applyTool(m, 1, 1, 'x')[1][1], '');
  assert.equal(applyTool(m, 1, 1, 'erase')[1][1], '');
});

test('X marks do not move each other', () => {
  let m = applyTool(emptyMarks(2, 2), 0, 0, 'x');
  m = applyTool(m, 1, 1, 'x');
  assert.equal(m[0][0], 'x');
  assert.equal(m[1][1], 'x');
});

test('undo and redo', () => {
  const h = new History(emptyMarks(2, 2));
  h.set(applyTool(h.marks, 0, 0, 'x'));
  h.set(applyTool(h.marks, 0, 1, 'p1'));
  h.undo();
  assert.equal(h.marks[0][1], '');
  assert.equal(h.marks[0][0], 'x');
  h.redo();
  assert.equal(h.marks[0][1], 'p1');
  h.undo(); h.undo();
  assert.equal(h.marks[0][0], '');
  assert.equal(h.undo(), false);
});

test('initials', () => {
  assert.equal(initials('Anna de Vries'), 'AV');
  assert.equal(initials('bob'), 'BO');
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
