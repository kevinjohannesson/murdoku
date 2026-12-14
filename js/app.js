import { listPuzzles, getPuzzle, putPuzzle, deletePuzzle } from './db.js';
import { emptyMarks, applyTool, History, initials, normalizeMarks, isConfirmed, confirmedId } from './marks.js';
import { warpImageData } from './warp.js';

const app = document.getElementById('app');
const VICTIM_COLOR = '#222';
const COLORS = ['#7a1f2b', '#1f5a7a', '#3d7a1f', '#a15c00', '#5b2b86', '#00796b', '#b0306a', '#4e5b31', '#8a4b2f', '#34495e'];
const MAX_SRC = 2000; // longest side of the photo we keep in memory while cropping
const OUT = 1200; // width of the flattened board image

// ---------- tiny DOM helper ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const go = (hash) => { location.hash = hash; };

// ---------- routing ----------
let cleanup = () => {};
async function route() {
  cleanup();
  cleanup = () => {};
  app.replaceChildren();
  const [, view, id] = location.hash.split('/');
  try {
    if (view === 'new') await newPuzzleView();
    else if (view === 'p' && id) await boardView(id);
    else if (view === 'edit' && id) await detailsView(await getPuzzle(id));
    else await listView();
  } catch (err) {
    console.error(err);
    app.replaceChildren(h('p', {}, 'Er ging iets mis: ' + err.message), h('a', { class: 'button', href: '#/' }, 'Terug naar puzzels'));
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();

// ---------- list ----------
async function listView() {
  const puzzles = await listPuzzles();
  const urls = [];
  cleanup = () => urls.forEach(URL.revokeObjectURL);
  app.append(
    h('h1', {}, 'Murdoku'),
    h('button', { class: 'primary', onclick: () => go('#/new') }, '+ Nieuwe puzzel van een foto'),
    puzzles.length
      ? h('div', { class: 'list' }, puzzles.map((p) => {
          const url = URL.createObjectURL(p.thumb || p.image);
          urls.push(url);
          return h('a', { class: 'tile' + (p.solved ? ' solved' : ''), href: `#/p/${p.id}` },
            h('div', { class: 'thumb' }, h('img', { src: url, alt: '' }), p.solved && h('span', { class: 'badge' }, '✓ Opgelost')),
            h('div', { class: 'name' }, p.name || 'Naamloos'),
            h('div', { class: 'date' }, new Date(p.updated).toLocaleDateString('nl-NL')));
        }))
      : h('div', { class: 'empty' }, 'Nog geen puzzels. Maak een foto van een puzzel uit het boek om te beginnen.'),
  );
}

// ---------- new puzzle: photo + crop ----------
async function newPuzzleView() {
  // The camera runs inside the page (getUserMedia), so the phone never switches to
  // its camera app, which on some phones unloads the browser and loses the photo.
  const library = h('input', { type: 'file', accept: 'image/*', class: 'file-input', id: 'photo' });
  app.append(
    header('Nieuwe puzzel', () => go('#/')),
    h('p', { class: 'hint' }, 'Maak een foto van het puzzelrooster, zo recht en zo goed belicht als het lukt.'),
    library,
    h('div', { class: 'row' },
      navigator.mediaDevices?.getUserMedia && h('button', { class: 'primary', onclick: cameraStep }, '📷 Foto maken'),
      h('label', { class: 'button', for: 'photo' }, '🖼 Kies uit foto\'s')),
  );
  for (const input of [library]) {
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      cropStep(await loadImage(file));
    });
  }
}

async function cameraStep() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
      audio: false,
    });
  } catch (err) {
    console.error(err);
    alertBox('De camera kon niet worden geopend. Controleer of deze site de camera mag gebruiken, of kies "Kies uit foto\'s".');
    return;
  }
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  const video = h('video', { autoplay: true, playsInline: true, muted: true });
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  const shoot = () => {
    if (!video.videoWidth) return;
    const w = video.videoWidth, hh = video.videoHeight;
    const scale = Math.min(1, MAX_SRC / Math.max(w, hh));
    const c = h('canvas', { width: Math.round(w * scale), height: Math.round(hh * scale) });
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    stop();
    cropStep(c);
  };
  app.replaceChildren(
    header('Foto maken', () => { stop(); route(); }),
    h('div', { class: 'camera' }, video),
    h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '12px' } },
      h('button', { class: 'shutter', 'aria-label': 'Foto maken', onclick: shoot })),
  );
  cleanup = stop;
}

function alertBox(text) {
  const d = h('dialog', {}, h('p', {}, text), h('div', { class: 'row' }, h('span', { class: 'spacer' }),
    h('button', { class: 'primary', onclick: () => d.close() }, 'Oké')));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

async function loadImage(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bmp = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  const w = bmp.width || bmp.naturalWidth, hgt = bmp.height || bmp.naturalHeight;
  const scale = Math.min(1, MAX_SRC / Math.max(w, hgt));
  const c = h('canvas', { width: Math.round(w * scale), height: Math.round(hgt * scale) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

function rotate(src) {
  const c = h('canvas', { width: src.height, height: src.width });
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return c;
}

function defaultQuad(src) {
  const ix = src.width * 0.12, iy = src.height * 0.12;
  return [
    { x: ix, y: iy }, { x: src.width - ix, y: iy },
    { x: src.width - ix, y: src.height - iy }, { x: ix, y: src.height - iy },
  ];
}

function cropStep(src) {
  let quad = defaultQuad(src);
  const canvas = h('canvas');
  const wrap = h('div', { class: 'crop-wrap' }, canvas);
  app.replaceChildren(
    header('Zet de hoeken goed', () => go('#/')),
    h('p', { class: 'hint' }, 'Sleep de vier stippen naar de buitenste hoeken van het puzzelrooster.'),
    wrap,
    h('div', { class: 'row', style: { marginTop: '12px' } },
      h('button', { onclick: () => { src = rotate(src); quad = defaultQuad(src); layout(); } }, '↻ Draaien'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'primary', onclick: () => detailsView(null, flatten(src, quad)) }, 'Volgende')),
  );

  let view = { s: 1, ox: 0, oy: 0 }, drag = -1, dpr = 1;
  const ctx = canvas.getContext('2d');
  const toScreen = (p) => ({ x: view.ox + p.x * view.s, y: view.oy + p.y * view.s });
  const toImage = (x, y) => ({
    x: Math.min(Math.max((x - view.ox) / view.s, 0), src.width),
    y: Math.min(Math.max((y - view.oy) / view.s, 0), src.height),
  });

  function layout() {
    dpr = window.devicePixelRatio || 1;
    const r = wrap.getBoundingClientRect();
    canvas.width = r.width * dpr;
    canvas.height = r.height * dpr;
    const pad = 24;
    const s = Math.min((r.width - pad * 2) / src.width, (r.height - pad * 2) / src.height);
    view = { s, ox: (r.width - src.width * s) / 2, oy: (r.height - src.height * s) / 2 };
    draw();
  }

  function draw() {
    const W = canvas.width / dpr, H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(src, view.ox, view.oy, src.width * view.s, src.height * view.s);
    const pts = quad.map(toScreen);
    // dim outside the quad
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 3; i >= 1; i--) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fill('evenodd');
    ctx.restore();
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === drag ? 6 : 12, 0, Math.PI * 2);
      ctx.fillStyle = i === drag ? 'rgba(255,204,0,.5)' : '#ffcc00';
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    if (drag >= 0) loupe(pts[drag], W);
  }

  // Magnified view of the area under the finger, so corners can be placed precisely.
  function loupe(p, W) {
    const R = 60, Z = 3;
    const cx = p.x < W / 2 ? W - R - 12 : R + 12, cy = R + 12;
    const ip = quad[drag];
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#222';
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    const s = view.s * Z;
    ctx.drawImage(src, cx - ip.x * s, cy - ip.y * s, src.width * s, src.height * s);
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  let grab = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    const m = local(e);
    let best = -1, bd = 48 * 48;
    quad.map(toScreen).forEach((p, i) => {
      const d = (p.x - m.x) ** 2 + (p.y - m.y) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) return;
    drag = best;
    const p = toScreen(quad[best]);
    grab = { x: p.x - m.x, y: p.y - m.y }; // keep the dot where it was grabbed, no jump
    canvas.setPointerCapture(e.pointerId);
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    const m = local(e);
    quad[drag] = toImage(m.x + grab.x, m.y + grab.y);
    draw();
  });
  const end = () => { drag = -1; draw(); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  window.addEventListener('resize', layout);
  cleanup = () => window.removeEventListener('resize', layout);
  requestAnimationFrame(layout);
}

// Straighten the selected area into a flat, square-ish image.
function flatten(src, quad) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const w = (dist(quad[0], quad[1]) + dist(quad[3], quad[2])) / 2;
  const hh = (dist(quad[0], quad[3]) + dist(quad[1], quad[2])) / 2;
  const outW = OUT, outH = Math.round(OUT * (hh / w));
  const sctx = src.getContext('2d');
  const sdata = sctx.getImageData(0, 0, src.width, src.height);
  const out = h('canvas', { width: outW, height: outH });
  const octx = out.getContext('2d');
  const odata = octx.createImageData(outW, outH);
  warpImageData(sdata, quad, outW, outH, odata);
  octx.putImageData(odata, 0, 0);
  return out;
}

const toBlob = (canvas, q = 0.85) => new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));

async function makeThumb(blobOrCanvas) {
  const srcImg = blobOrCanvas instanceof Blob ? await createImageBitmap(blobOrCanvas) : blobOrCanvas;
  const s = 240 / Math.max(srcImg.width, srcImg.height);
  const c = h('canvas', { width: Math.round(srcImg.width * s), height: Math.round(srcImg.height * s) });
  c.getContext('2d').drawImage(srcImg, 0, 0, c.width, c.height);
  return toBlob(c, 0.7);
}

// ---------- details: name, grid size, people ----------
async function detailsView(existing, flatCanvas) {
  if (!existing && !flatCanvas) return go('#/');
  const isNew = !existing;
  let rows = existing?.rows ?? 6, cols = existing?.cols ?? 6;
  const imgUrl = URL.createObjectURL(isNew ? await toBlob(flatCanvas, 0.9) : existing.image);
  cleanup = () => URL.revokeObjectURL(imgUrl);

  const name = h('input', { type: 'text', value: existing?.name ?? '', placeholder: 'bijv. Boek 1, puzzel 12' });
  // People are A, B, C… plus V for the victim, like in the books.
  let suspects = existing ? existing.people.filter((x) => !x.victim).length : rows - 1;
  let suspectsTouched = !!existing;
  const suspectsOut = h('output', {}, suspects);
  const lettersHint = h('p', { class: 'hint' });
  const showLetters = () => {
    suspectsOut.textContent = suspects;
    lettersHint.textContent = [...suspectLetters(suspects), 'V (slachtoffer)'].join(', ');
  };
  const cells = h('div', { class: 'cells' });
  const img = h('img', { src: imgUrl, alt: '' });
  const board = h('div', { class: 'board', style: { maxWidth: '520px' } }, img, cells);

  const rowsOut = h('output', {}, rows), colsOut = h('output', {}, cols);
  const drawGrid = () => {
    if (!suspectsTouched) { suspects = Math.min(rows, cols) - 1; showLetters(); }
    rowsOut.textContent = rows;
    colsOut.textContent = cols;
    cells.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    cells.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    cells.replaceChildren(...Array.from({ length: rows * cols }, () => h('div', { class: 'cell preview' })));
  };
  const stepper = (get, set) => h('div', { class: 'stepper' },
    h('button', { onclick: () => { set(Math.max(3, get() - 1)); drawGrid(); } }, '−'),
    get === getRows ? rowsOut : colsOut,
    h('button', { onclick: () => { set(Math.min(16, get() + 1)); drawGrid(); } }, '+'));
  function getRows() { return rows; }
  function getCols() { return cols; }

  async function save() {
    const old = existing?.people ?? [];
    const list = [...suspectLetters(suspects), 'V'].map((n, i) => {
      const keep = old.find((p) => p.name === n);
      if (keep) return keep;
      return n === 'V'
        ? { id: 'pV', name: 'V', victim: true, color: VICTIM_COLOR }
        : { id: 'p' + n, name: n, color: COLORS[i % COLORS.length] };
    });
    const ids = new Set(list.map((p) => p.id));
    // keep marks that still fit the grid and still refer to a known person
    const marks = normalizeMarks(existing?.marks, rows, cols)
      .map((row) => row.map((cell) => cell.filter((v) => v === 'x' || ids.has(v.replace(/^=/, '')))));
    const now = Date.now();
    const p = {
      ...(existing ?? { id: uid(), created: now }),
      name: name.value.trim() || 'Naamloze puzzel',
      rows, cols, people: list, marks, updated: now,
    };
    if (isNew) {
      p.image = await toBlob(flatCanvas, 0.9);
      p.thumb = await makeThumb(flatCanvas);
    }
    await putPuzzle(p);
    go(`#/p/${p.id}`);
  }

  app.replaceChildren(
    header(isNew ? 'Puzzelgegevens' : 'Puzzel bewerken', () => (isNew ? go('#/') : history.back())),
    board,
    h('p', { class: 'hint' }, 'Stel de rijen en kolommen zo in dat de stippellijnen over de vakjes op de foto vallen.'),
    h('div', { class: 'row', style: { gap: '24px' } },
      h('div', { class: 'field' }, h('span', {}, 'Rijen'), stepper(getRows, (v) => (rows = v))),
      h('div', { class: 'field' }, h('span', {}, 'Kolommen'), stepper(getCols, (v) => (cols = v)))),
    h('label', { class: 'field' }, h('span', {}, 'Naam'), name),
    h('div', { class: 'field' }, h('span', {}, 'Verdachten (zonder het slachtoffer)'),
      h('div', { class: 'stepper' },
        h('button', { onclick: () => { suspects = Math.max(1, suspects - 1); suspectsTouched = true; showLetters(); } }, '−'),
        suspectsOut,
        h('button', { onclick: () => { suspects = Math.min(20, suspects + 1); suspectsTouched = true; showLetters(); } }, '+')),
      lettersHint),
    h('div', { class: 'row' },
      !isNew && h('button', {
        class: 'danger',
        onclick: async () => {
          if (!confirm('Deze puzzel verwijderen?')) return;
          await deletePuzzle(existing.id);
          go('#/');
        },
      }, 'Puzzel verwijderen'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'primary', onclick: save }, isNew ? 'Begin puzzel' : 'Opslaan')),
  );
  drawGrid();
  showLetters();
}

// A, B, C… skipping V, which is reserved for the victim.
function suspectLetters(n) {
  return 'ABCDEFGHIJKLMNOPQRSTUWXYZ'.slice(0, n).split('');
}

// ---------- board ----------
async function boardView(id) {
  const p = await getPuzzle(id);
  if (!p) return go('#/');
  const hist = new History(normalizeMarks(p.marks, p.rows, p.cols));
  let tool = p.people[0]?.id ?? 'x';
  const byId = Object.fromEntries(p.people.map((x) => [x.id, x]));
  const imgUrl = URL.createObjectURL(p.image);

  let saveTimer;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => putPuzzle({ ...p, marks: hist.marks, updated: Date.now() }), 250);
  };
  const flush = () => { if (saveTimer) { clearTimeout(saveTimer); putPuzzle({ ...p, marks: hist.marks, updated: Date.now() }); } };

  const cells = h('div', { class: 'cells', style: { gridTemplateColumns: `repeat(${p.cols}, 1fr)`, gridTemplateRows: `repeat(${p.rows}, 1fr)` } });
  const img = h('img', { src: imgUrl, alt: '' });
  const board = h('div', { class: 'board' }, img, cells);
  const lettersEl = h('div', { class: 'letters' });
  const toolsEl = h('div', { class: 'tools' });
  const undoBtn = toolButton('↶', 'Ongedaan', () => { if (hist.undo()) { persist(); render(); } });
  const redoBtn = toolButton('↷', 'Opnieuw', () => { if (hist.redo()) { persist(); render(); } });
  const solvedBtn = h('button', {
    onclick: () => {
      p.solved = !p.solved;
      p.solvedAt = p.solved ? Date.now() : undefined;
      persist();
      render();
    },
  });

  function sizeBoard() {
    // Fit the board between the header and the toolbar on any screen.
    const aspect = img.naturalHeight / img.naturalWidth || p.rows / p.cols;
    const availW = app.clientWidth - 24;
    const top = board.getBoundingClientRect().top + window.scrollY;
    const toolbar = app.querySelector('.toolbar');
    const availH = window.innerHeight - top - (toolbar?.offsetHeight ?? 200) - 16;
    const w = Math.max(240, Math.min(availW, availH / aspect));
    board.style.width = w + 'px';
    board.style.height = w * aspect + 'px';
    board.style.setProperty('--cell-font', `${Math.max(10, (w / p.cols) * 0.32)}px`);
  }

  function render() {
    cells.replaceChildren(...hist.marks.flatMap((row, r) => row.map((v, c) => {
      let inner = null;
      const people = v.filter((id) => byId[id]);
      const conf = confirmedId(v);
      if (v[0] === 'x') inner = cross();
      else if (conf && byId[conf]) {
        inner = h('span', { class: 'people n1' },
          h('span', { class: 'person confirmed', style: { background: byId[conf].color } }, initials(byId[conf].name)));
      } else if (people.length) {
        const n = people.length;
        inner = h('span', { class: 'people n' + (n === 1 ? 1 : n <= 4 ? 4 : 9) }, people.map((id) =>
          h('span', { class: 'person', style: { background: byId[id].color } }, initials(byId[id].name))));
      }
      return h('button', {
        class: 'cell',
        'aria-label': `Rij ${r + 1}, kolom ${c + 1}`,
        onclick: () => {
          if (hist.set(applyTool(hist.marks, r, c, tool))) { persist(); render(); return; }
          // Explain why nothing happened.
          if (tool === 'confirm' && !isConfirmed(v)) {
            toast(people.length > 1 ? 'Laat maar één letter in dit vakje staan, dan kun je hem zeker maken.' : 'Zet eerst een letter in dit vakje en tik er dan met Zeker weten op.');
          } else if (isConfirmed(v) && tool !== 'erase') {
            toast('Dit vakje staat vast. Tik erop met ✓ Zeker weten om het los te maken.');
          }
        },
      }, inner);
    })));
    const pick = (id) => () => { tool = id; render(); };
    lettersEl.replaceChildren(...p.people.map((x) => h('button', {
      class: 'letter' + (tool === x.id ? ' active' : ''),
      style: { background: x.color },
      'aria-label': x.victim ? 'Slachtoffer' : x.name,
      onclick: pick(x.id),
    }, initials(x.name))));
    toolsEl.replaceChildren(
      toolButton(h('span', { class: 'chip confirm' }, '✓'), 'Zeker weten', pick('confirm'), tool === 'confirm'),
      toolButton(h('span', { class: 'chip x' }, cross()), 'Niet hier', pick('x'), tool === 'x'),
      toolButton(h('span', { class: 'chip erase' }, '⌫'), 'Gum', pick('erase'), tool === 'erase'),
      undoBtn, redoBtn,
    );
    solvedBtn.textContent = p.solved ? '✓ Opgelost' : 'Markeer als opgelost';
    solvedBtn.classList.toggle('primary', !!p.solved);
    board.classList.toggle('is-solved', !!p.solved);
    undoBtn.disabled = !hist.past.length;
    redoBtn.disabled = !hist.future.length;
  }

  app.append(
    header(p.name, () => go('#/'), h('button', { onclick: () => { flush(); go(`#/edit/${p.id}`); } }, 'Bewerken')),
    board,
    h('div', { class: 'toolbar' }, lettersEl, toolsEl),
    // Rarely used, so these sit below the toolbar (scroll down to reach them).
    h('div', { class: 'extras' }, solvedBtn,
      h('button', {
        class: 'danger',
        onclick: () => {
          if (confirm('Het hele bord leegmaken?') && hist.set(emptyMarks(p.rows, p.cols))) { persist(); render(); }
        },
      }, 'Bord leegmaken')),
  );
  img.onload = sizeBoard;
  render();
  sizeBoard();
  window.addEventListener('resize', sizeBoard);
  window.addEventListener('pagehide', flush);
  cleanup = () => {
    flush();
    window.removeEventListener('resize', sizeBoard);
    window.removeEventListener('pagehide', flush);
    URL.revokeObjectURL(imgUrl);
  };
}

function toolButton(icon, label, onclick, active = false) {
  return h('button', { class: 'tool' + (active ? ' active' : ''), onclick },
    typeof icon === 'string' ? h('span', { class: 'chip icon' }, icon) : icon,
    h('span', { class: 'label' }, label));
}

// A bold cross with a white outline so it stands out on any photo.
function cross() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'x');
  svg.innerHTML =
    '<path d="M22 22 L78 78 M78 22 L22 78" stroke="#fff" stroke-width="24" stroke-linecap="round"/>' +
    '<path d="M22 22 L78 78 M78 22 L22 78" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>';
  return svg;
}

let toastTimer;
function toast(text) {
  let el = document.querySelector('.toast');
  if (!el) document.body.append((el = h('div', { class: 'toast', role: 'status' })));
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function header(title, onBack, ...extra) {
  return h('header', { class: 'bar' },
    h('button', { onclick: onBack, 'aria-label': 'Terug' }, '‹ Terug'),
    h('h2', {}, title),
    ...extra);
}
