// Pure board logic. A board is an array of rows; each cell is
// '' (empty), 'x' (ruled out) or a person id.

export function emptyMarks(rows, cols) {
  return Array.from({ length: rows }, () => Array(cols).fill(''));
}

export function cloneMarks(m) {
  return m.map((r) => r.slice());
}

// Apply a tool to a cell and return the new board (input is untouched).
// tool: 'x' | 'erase' | a person id.
export function applyTool(marks, r, c, tool) {
  const next = cloneMarks(marks);
  const cur = next[r][c];
  if (tool === 'erase') {
    next[r][c] = '';
  } else if (cur === tool) {
    next[r][c] = ''; // tapping the same mark again clears it
  } else {
    if (tool !== 'x') {
      // Each person stands in exactly one square: move them if already placed.
      for (const row of next) {
        for (let i = 0; i < row.length; i++) if (row[i] === tool) row[i] = '';
      }
    }
    next[r][c] = tool;
  }
  return next;
}

export function sameMarks(a, b) {
  return a.length === b.length && a.every((row, r) => row.every((v, c) => v === b[r][c]));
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
