// Pure board logic. A board is an array of rows; each cell is an array of
// marks: [] (empty), ['x'] (nobody here) or one or more person ids.

export function emptyMarks(rows, cols) {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => []));
}

export function cloneMarks(m) {
  return m.map((r) => r.map((cell) => cell.slice()));
}

// Older saves stored one string per cell; turn those into arrays.
export function normalizeMarks(m, rows, cols) {
  const out = emptyMarks(rows, cols);
  (m ?? []).forEach((row, r) => row.forEach((v, c) => {
    if (r >= rows || c >= cols) return;
    out[r][c] = Array.isArray(v) ? v.slice() : v ? [v] : [];
  }));
  return out;
}

// A confirmed person is stored as '=<id>' and is the only entry in its cell.
export const isConfirmed = (cell) => cell.length === 1 && cell[0].startsWith('=');
export const confirmedId = (cell) => (isConfirmed(cell) ? cell[0].slice(1) : null);

// Apply a tool to a cell and return the new board (input is untouched).
// tool: 'x' | 'erase' | 'confirm' | a person id.
export function applyTool(marks, r, c, tool) {
  const next = cloneMarks(marks);
  const cell = next[r][c];
  if (tool === 'erase') {
    next[r][c] = [];
  } else if (tool === 'confirm') {
    if (isConfirmed(cell)) {
      next[r][c] = [confirmedId(cell)]; // un-confirm; the X's stay (use undo to remove them)
    } else {
      const people = cell.filter((v) => v !== 'x');
      if (people.length !== 1) return next; // nothing to confirm, or not clear who
      const id = people[0];
      next.forEach((row, rr) => row.forEach((other, cc) => {
        if ((rr === r && cc === c) || isConfirmed(other)) return;
        if (rr === r || cc === c) row[cc] = ['x']; // nobody else in this row or column
        else row[cc] = other.filter((v) => v !== id); // this person isn't anywhere else
      }));
      next[r][c] = ['=' + id];
    }
  } else if (isConfirmed(cell)) {
    return next; // confirmed squares are locked; use Confirm again or Erase
  } else if (tool === 'x') {
    next[r][c] = cell.length === 1 && cell[0] === 'x' ? [] : ['x'];
  } else if (cell.includes(tool)) {
    next[r][c] = cell.filter((v) => v !== tool); // tapping again removes that letter
  } else {
    next[r][c] = [...cell.filter((v) => v !== 'x'), tool].sort();
  }
  return next;
}

export function sameMarks(a, b) {
  return a.length === b.length &&
    a.every((row, r) => row.length === b[r].length && row.every((v, c) => v.join() === b[r][c].join()));
}

// Undo/redo history around a board.
export class History {
  constructor(marks) {
    this.marks = marks;
    this.past = [];
    this.future = [];
  }
  set(next) {
    if (sameMarks(next, this.marks)) return false;
    this.past.push(this.marks);
    if (this.past.length > 200) this.past.shift();
    this.marks = next;
    this.future = [];
    return true;
  }
  undo() {
    if (!this.past.length) return false;
    this.future.push(this.marks);
    this.marks = this.past.pop();
    return true;
  }
  redo() {
    if (!this.future.length) return false;
    this.past.push(this.marks);
    this.marks = this.future.pop();
    return true;
  }
}

export function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
