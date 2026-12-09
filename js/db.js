// Tiny IndexedDB store: puzzles are kept on the device, photos included.
const DB = 'murdoku', STORE = 'puzzles';
let dbp;

function open() {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}

export const getPuzzle = (id) => tx('readonly', (s) => s.get(id));
export const putPuzzle = (p) => tx('readwrite', (s) => s.put(p));
export const deletePuzzle = (id) => tx('readwrite', (s) => s.delete(id));
export const listPuzzles = async () =>
  ((await tx('readonly', (s) => s.getAll())) || []).sort((a, b) => b.updated - a.updated);

// Ask the browser not to clear our data when space runs low.
navigator.storage?.persist?.();
