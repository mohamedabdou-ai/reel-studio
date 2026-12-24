/**
 * What the check does inside the page. The function is sent to the browser as text, so it uses nothing from this file.
 * Every measure is in the units of the 1080 by 1920 frame, however small the picture stands on the screen.
 */
export function installCheck() {
  const W = 1080, H = 1920, wait = (ms) => new Promise((done) => setTimeout(done, ms)), turn = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  const {store, library} = window.__review, {session, director, cards, limits} = library, file = window.__limits ??= structuredClone(limits);
  const until = async (test, ms, every = 40) => { for (const end = performance.now() + ms; performance.now() < end; await wait(every)) { const value = test(); if (value) return value; } return null; };
  const slot = (key) => document.querySelector(`.lb-card[data-card="${key}"]`);
  /** The whole frame a picture is drawn in, though a card shows a window of it. */
  const frameOf = (root) => [...root.querySelectorAll('*')].find((el) => el.offsetWidth === W && el.offsetHeight === H) ?? null;
  const preview = () => { for (const el of document.querySelectorAll('.rv-app *')) if (el.offsetWidth === W && el.offsetHeight === H && !el.closest('.lb')) return el; return null; };

  /** Every line of text and every drawing of a word on a canvas: where it stands, how large, and how much of it a clipping box cuts away. */
  const pen = document.createElement('canvas').getContext('2d');
  /** How far the letters stay inside the top and bottom of their line, as shares of its height. */
  function inkOf(text, style) {
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const {fontBoundingBoxAscent: up, fontBoundingBoxDescent: down, actualBoundingBoxAscent: high, actualBoundingBoxDescent: low} = pen.measureText(text);
    return up + down > 0 ? {top: (up - high) / (up + down), bottom: (down - low) / (up + down)} : {top: 0.18, bottom: 0.18};
  }
  const rgba = (color) => { const parts = color === 'none' ? null : color.match(/[\d.]+/g)?.map(Number); return parts ? [parts[0], parts[1], parts[2], parts[3] ?? 1] : [0, 0, 0, 0]; }, alpha = (color) => rgba(color)[3];
  /** How much larger or smaller an element is drawn than its own style says, and how wide its letters are left beside their height. A turn does not count. */
  function pressOf(el, frame) {
    let all = new DOMMatrix(), svg = 1;
    for (let n = el; n && n !== frame; n = n.parentElement) {
      const s = getComputedStyle(n), own = s.scale === 'none' ? [1] : s.scale.split(' ').map(Number);
      all = new DOMMatrix([own[0], 0, 0, own[1] ?? own[0], 0, 0]).multiply(s.transform === 'none' ? undefined : new DOMMatrixReadOnly(s.transform)).multiply(all);
      if (n instanceof SVGSVGElement && n.viewBox.baseVal?.width) svg *= Math.min(n.clientWidth / n.viewBox.baseVal.width, n.clientHeight / n.viewBox.baseVal.height);
    }
    return {zoom: Math.sqrt(Math.abs(all.a * all.d - all.b * all.c)) * svg, narrow: Math.hypot(all.a, all.b) / Math.max(1e-6, Math.hypot(all.c, all.d))};
  }
  /** A plain filled shape. A texture or a glow over the words is part of the look, and so is a marker that lets the ink through, whichever element says so. */
  const printed = (el, frame) => { for (let n = el; n && n !== frame; n = n.parentElement) if (getComputedStyle(n).mixBlendMode !== 'normal') return true; return false; };
  /** A colour that runs into another covers as one does when none of its stops lets the words through. */
  const stops = (paint) => { const own = /^url\("?#([^")]+)/.exec(paint), all = own ? [...document.querySelectorAll(`#${CSS.escape(own[1])} stop`)].map((n) => { const s = getComputedStyle(n); return alpha(s.stopColor) * Number(s.stopOpacity); }) : /gradient\(/.test(paint) && !/url\(/.test(paint) ? (paint.match(/rgba?\([^)]*\)/g) ?? []).map(alpha) : []; return all.length ? Math.min(...all) : 0; };
  const solid = (el, frame) => {
    const s = getComputedStyle(el), sharp = s.filter === 'none' || /^(drop-shadow\((?:[^()]|\([^()]*\))*\)\s*)+$/.test(s.filter); if (!sharp || printed(el, frame)) return false;
    return (el instanceof SVGGeometryElement ? Math.max(/^url/.test(s.fill) ? 0 : alpha(s.fill), stops(s.fill)) * Number(s.fillOpacity) : Math.max(alpha(s.backgroundColor), stops(s.backgroundImage))) >= 0.6;
  };
  /** The part of a line's box its letters fill. In a line that reads `down` the page (1) or up it (-1), the ink stands between its left and its right side. */
  const filled = (r, ink, down) => !down ? {left: r.left, right: r.right, top: r.top + r.height * ink.top, bottom: r.bottom - r.height * ink.bottom}
    : {left: r.left + r.width * (down > 0 ? ink.bottom : ink.top), right: r.right - r.width * (down > 0 ? ink.top : ink.bottom), top: r.top, bottom: r.bottom};
  /** A place in a word: a share of the way along its letters, and a share of the way from one side of them to the other. */
  const placeIn = (box, down, along, across) => { const [x, y] = down ? [across, along] : [along, across]; return [box.left + (box.right - box.left) * x, box.top + (box.bottom - box.top) * y]; };
  /** The share of a line through the middle of the letters that stands behind a shape drawn after them, asked at so many points. */
  function covered(el, box, down, frame, seen, points) {
    let hidden = 0;
    for (let i = 0; i < points; i += 1) {
      const stack = document.elementsFromPoint(...placeIn(box, down, (i + 0.5) / points, 0.5)).filter((n) => frame.contains(n)), mine = stack.indexOf(el);
      const above = mine >= 0 ? stack.slice(0, mine) : stack.filter((n) => el.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (above.some((n) => !n.contains(el) && !el.contains(n) && solid(n, frame) && seen(n) >= 0.6)) hidden += 1;
    }
    return hidden / points;
  }
  /** How far an element is turned, with everything it stands in. */
  function turnOf(el, frame) {
    let angle = 0; for (let n = el; n && n !== frame; n = n.parentElement) { const s = getComputedStyle(n), m = s.transform === 'none' ? null : new DOMMatrixReadOnly(s.transform); angle += (m ? Math.atan2(m.b, m.a) : 0) + (s.rotate === 'none' ? 0 : (parseFloat(s.rotate) || 0) * Math.PI / 180); }
    return angle;
  }
  /**
   * How much of the letters a cut-out edge takes away, across and along, in units of the frame. A clear sheet laid inside the element shows the shape: the
   * browser finds it wherever nothing cuts it away. A word drawn in SVG is looked for itself. A point outside the window of the card says nothing.
   */
  function shorn(el, r, ink, frame, k) {
    const angle = turnOf(el, frame), cos = Math.cos(angle), sin = Math.sin(angle), flat = cos * cos - sin * sin; if (Math.abs(flat) < 0.2) return {across: 0, along: 0};
    const w = (r.width * Math.abs(cos) - r.height * Math.abs(sin)) / flat, h = (r.height * Math.abs(cos) - r.width * Math.abs(sin)) / flat, step = 2 / k, sheet = el instanceof SVGElement ? el : el.appendChild(document.createElement('i'));
    if (sheet !== el) sheet.style.cssText = 'position:absolute;left:-4000px;top:-4000px;width:9000px;height:9000px';
    // Places in the word's own box, from its middle: `a` along the line, `b` down from it.
    const gone = (a, b) => { const stack = document.elementsFromPoint(r.left + r.width / 2 + a * cos - b * sin, r.top + r.height / 2 + a * sin + b * cos); return stack.some((n) => frame.contains(n)) && !stack.includes(sheet); };
    const top = -h / 2 + h * ink.top, bottom = h / 2 - h * ink.bottom, middle = (top + bottom) / 2;
    const from = (room, place) => { let n = 0; while ((n + 0.5) * step < room && gone(...place((n + 0.5) * step))) n += 1; return n * 2; };
    try {
      const left = from(w, (d) => [-w / 2 + d, middle]), right = from(w, (d) => [w / 2 - d, middle]), rest = w - (left + right) / k;
      if (rest <= 0) return {across: left, along: 0};
      // Above and below, the letters are asked where they are still there.
      return {across: left + right, along: Math.max(...[0.15, 0.5, 0.85].map((part) => { const a = -w / 2 + left / k + rest * part; return from(bottom - top, (d) => [a, top + d]) + from(bottom - top, (d) => [a, bottom - d]); }))};
    } finally { if (sheet !== el) sheet.remove(); }
  }
  function drawn(frame) {
    const box = frame.getBoundingClientRect(), k = W / box.width, x = (v) => (v - box.left) * k, y = (v) => (v - box.top) * k, out = [];
    const seen = (el) => { let o = 1; for (let n = el; n && n !== frame.parentElement; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || s.display === 'none') return 0; o *= Number(s.opacity); } return o; };
    // Small drawings made of lines, a check box or an arrow. They hide next to nothing, and still no word is read through one.
    const drawings = [...frame.querySelectorAll('svg *')].filter((n) => n instanceof SVGGeometryElement && !n.closest('defs,clipPath,mask,pattern')).filter((n) => { const s = getComputedStyle(n); return s.fill === 'none' && s.stroke !== 'none' && parseFloat(s.strokeWidth) > 0 && seen(n) > 0.35; })
      .map((n) => ({n, r: n.getBoundingClientRect()})).filter(({r}) => [r.width, r.height].every((side) => side * k >= 14 && side * k <= 150));
    /** How much of a word, along it, their lines run through. */
    function crossed(box, down) {
      const near = drawings.filter(({r}) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top).map(({n}) => n); if (!near.length) return 0;
      const long = (down ? box.bottom - box.top : box.right - box.left) * k, count = Math.max(1, Math.round(long / 4)), rows = [0.1, 0.3, 0.5, 0.7, 0.9]; let hit = 0;
      for (let i = 0; i < count; i += 1) if (rows.some((row) => document.elementsFromPoint(...placeIn(box, down, (i + 0.5) / count, row)).some((n) => near.includes(n)))) hit += 1;
      return Math.round(hit * long / count);
    }
    /** What a line of words stands on: the first element under its middle that has a ground or a border of its own. How far the line leaves it on one side. The whole page is no plate, and neither is a round shape. */
    const plate = (n) => { const s = getComputedStyle(n); if (n instanceof SVGElement) return n instanceof SVGGeometryElement && !/^(circle|ellipse)$/.test(n.localName) && seen(n) > 0.35 && (/^url/.test(s.fill) || alpha(s.fill) * Number(s.fillOpacity) >= 0.25); return seen(n) > 0.35 && (alpha(s.backgroundColor) >= 0.25 || s.backgroundImage !== 'none' || (parseFloat(s.borderLeftWidth) > 0 && parseFloat(s.borderRightWidth) > 0 && alpha(s.borderLeftColor) > 0.15)); };
    function past(el, r, down) {
      const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).filter((n) => frame.contains(n)), mine = stack.indexOf(el), own = mine < 0 ? null : stack.slice(mine).find(plate)?.getBoundingClientRect();
      return own && own.width * k < 1000 ? Math.max(0, ...(down ? [own.top - r.top, r.bottom - own.bottom] : [own.left - r.left, r.right - own.right])) * k : 0;
    }
    const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      const el = node.parentElement, text = node.data.replace(/\s+/g, ' ').trim();
      if (!text || el.closest('style,script,filter,defs')) continue;
      // A section number drawn as a faint outline is part of the ground: it is compared with the video and not judged.
      const look = getComputedStyle(el), sight = seen(el), dye = el instanceof SVGElement ? look.fill : look.webkitTextFillColor || look.color, picture = look.webkitBackgroundClip === 'text' || /^url/.test(dye), paint = picture ? [0, 0, 0, 0] : rgba(dye), full = picture ? 1 : paint[3], faint = sight * full < 0.35;
      if (sight * Math.max(full, parseFloat(look.webkitTextStrokeWidth) > 0 ? alpha(look.webkitTextStrokeColor) : 0) < 0.02) continue;
      const ink = inkOf(text, look), {zoom, narrow} = pressOf(el, frame), caption = Boolean(el.closest('[data-caption-layer]')), turn = Math.sin(turnOf(el, frame)), down = Math.abs(turn) > 0.8 ? Math.sign(turn) : 0; let shaped = false, edged = false;
      const range = document.createRange(); range.selectNodeContents(node);
      const clip = {left: -1e6, right: 1e6, top: -1e6, bottom: 1e6};
      for (let n = el; n && n !== frame; n = n.parentElement) {
        const s = getComputedStyle(n); if (s.clipPath !== 'none') shaped = edged = true; if (s.maskImage && s.maskImage !== 'none') shaped = true;
        if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue;
        const r = n.getBoundingClientRect(); clip.left = Math.max(clip.left, x(r.left)); clip.right = Math.min(clip.right, x(r.right)); clip.top = Math.max(clip.top, y(r.top)); clip.bottom = Math.min(clip.bottom, y(r.bottom));
      }
      // The line a word stands on is counted from the start of the text, because the boxes of a turned line stand at many heights.
      const boxes = (from, to) => { range.setStart(node, from); range.setEnd(node, to); return [...range.getClientRects()].filter((r) => r.width >= 0.5); }, lines = boxes(0, node.length);
      // Each word with its own ink, as much of it as an edge leaves.
      const words = [...node.data.matchAll(/\S+/g)].flatMap(({0: word, index}) => {
        const own = inkOf(word, look), first = boxes(0, index + 1).length - 1;
        return boxes(index, index + word.length).map((r, i) => {
          const box = filled(r, own, down), at = {left: Math.max(clip.left, x(box.left)), right: Math.min(clip.right, x(box.right)), top: Math.max(clip.top, y(box.top)), bottom: Math.min(clip.bottom, y(box.bottom))};
          return {row: first + i, ...at, covered: faint ? 0 : covered(el, box, down, frame, seen, 5), crossed: faint ? 0 : crossed(box, down)};
        }).filter((at) => at.right > at.left && at.bottom > at.top);
      });
      // The English words with the box of their letters alone, in the order they are written in. A sign that follows a name stands on its other side in an Arabic line.
      const latin = down ? [] : [...node.data.matchAll(/[A-Za-z][A-Za-z0-9]*/g)].flatMap(({0: word, index}) => boxes(index, index + word.length).slice(0, 1).map((r) => ({word, left: x(r.left), right: x(r.right), top: y(r.top), bottom: y(r.bottom)})));
      const parts = lines.map((r, i) => {
        const box = filled(r, ink, down), at = {text, kind: 'text', color: [...paint.slice(0, 3), paint[3] * sight], size: Math.round(parseFloat(look.fontSize) * zoom), face: `${look.fontFamily} ${look.fontWeight} ${look.fontStyle}`, narrow: Math.round(narrow * 100) / 100, caption, faint, shaped, upright: down !== 0, left: x(box.left), right: x(box.right), top: y(box.top), bottom: y(box.bottom)};
        const edge = edged ? shorn(el, r, ink, frame, k) : {across: 0, along: 0};
        const across = Math.min(at.right - at.left, Math.max(edge.across, Math.max(0, clip.left - at.left) + Math.max(0, at.right - clip.right))), along = Math.min(at.bottom - at.top, Math.max(edge.along, Math.max(0, clip.top - at.top) + Math.max(0, at.bottom - clip.bottom)));
        return {...at, words: words.filter(({row}) => row === i), ...(i === 0 && latin.length ? {latin} : {}), cut: Math.max(across, along), covered: faint ? 0 : covered(el, box, down, frame, seen, 9), past: faint ? 0 : Math.round(past(el, r, down)), shown: Math.max(0, at.right - at.left - across) * Math.max(0, at.bottom - at.top - along), whole: (at.right - at.left) * (at.bottom - at.top)};
      });
      // Words that are nearly all behind an edge or a shape stand there on purpose, as the next digit of a rolling number does.
      const sum = (key) => parts.reduce((total, part) => total + part[key], 0);
      if (sum('shown') > 0.25 * sum('whole') && parts.some((part) => part.covered < 0.9)) out.push(...parts);
    }
    for (const canvas of frame.querySelectorAll('canvas[data-arabic-move]')) {
      const {width: w, height: h} = canvas, data = canvas.getContext('2d').getImageData(0, 0, w, h).data, rows = [], sx = W / w, sy = H / h;
      let left = w, right = -1;
      for (let j = 0; j < h; j += 1) { let n = 0; for (let i = 0; i < w; i += 1) if (data[(j * w + i) * 4 + 3] > 90) { n += 1; if (i < left) left = i; if (i > right) right = i; } if (n > w * 0.004) rows.push(j); }
      if (rows.length) out.push({text: canvas.dataset.arabicMove, kind: 'ink', color: [0, 0, 0, 0], left: left * sx, right: (right + 1) * sx, top: rows[0] * sy, bottom: (rows.at(-1) + 1) * sy, cut: left === 0 || right === w - 1 || rows[0] === 0 || rows.at(-1) === h - 1 ? 1e3 : 0, rows: rows.map((j) => Math.round(j * sy))});
    }
    // A lens draws its words twice, the second time larger and cut to its glass. The plain copy is the one to judge.
    return out.filter((item) => !item.shaped || !out.some((other) => !other.shaped && other.text === item.text));
  }

  /** The points of a picture of the wall that stand inside the letters' box of each word, cut along the word. `at` is the frame on the page, `window` the part of it the card shows. */
  function strips(item, {data, width, k, left, top}, at, window) {
    const px = (v) => ((at.x + v * at.width / W) - left) * k, py = (v) => ((at.y + v * at.height / H) - top) * k;
    const x0 = Math.max(px(item.left), (window.left - left) * k), x1 = Math.min(px(item.right), (window.right - left) * k), y0 = Math.max(py(item.top), (window.top - top) * k), y1 = Math.min(py(item.bottom), (window.bottom - top) * k);
    if (x1 - x0 < 4 || y1 - y0 < 4) return null;
    // A drawing of a word has wide gaps, so it is asked as a whole, and more closely. A line that reads down the page is cut from its top to its foot.
    const ink = item.kind === 'ink', [long, thick] = item.upright ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0], count = ink ? 1 : Math.min(6, Math.max(1, Math.round(long / (2 * thick)))), step = long / count, across = Math.min(ink ? 96 : 16, Math.floor(step)), down = Math.min(ink ? 48 : 8, Math.floor(thick));
    return Array.from({length: count}, (_, n) => Array.from({length: across * down}, (_, i) => {
      const a = step * (n + (i % across + 0.5) / across), b = thick * (Math.floor(i / across) + 0.5) / down, [x, y] = (item.upright ? [x0 + b, y0 + a] : [x0 + a, y0 + b]).map(Math.floor), from = (y * width + x) * 4; return [data[from], data[from + 1], data[from + 2]];
    }).flat());
  }
  async function pixels(picture, box) {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(picture), (c) => c.charCodeAt(0))], {type: 'image/png'})), {width, height} = image, pen = new OffscreenCanvas(width, height).getContext('2d', {willReadFrequently: true});
    pen.drawImage(image, 0, 0); image.close(); return {data: pen.getImageData(0, 0, width, height).data, width, k: width / box.width, left: box.left, top: box.top};
  }

  /** Gives each word the points of the picture it stands on. */
  const colour = (items, wall, frame, window = frame) => { const at = frame.getBoundingClientRect(), part = window.getBoundingClientRect(); for (const item of items) if (!item.faint) item.strips = strips(item, wall, at, part); return items; };

  const strings = (value) => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
  // The order of the keys says nothing about an edit.
  const said = (value) => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  const entries = () => director.getState().wall?.entries ?? [], entry = (key) => entries().find(({card}) => card.key === key);
  // Only what can be pointed at can be asked for by its place.
  if (!document.getElementById('check-style')) document.head.append(Object.assign(document.createElement('style'), {id: 'check-style', textContent: '.lb-card [data-card-scene] *, .rv-app [class*=player] * { pointer-events: auto !important } .check-bare [data-caption-layer] { opacity: 0 !important }'}));

  /** Waits until a part of the page draws the same thing twice in a row. */
  async function still(read) { for (let last = '', same = 0, end = performance.now() + 15000; same < 2 && performance.now() < end; await wait(45)) { const now = read(); same = now === last ? same + 1 : 0; last = now; } }
  /** Waits until every usable card in the window shows the scene its click would insert, and the creator's own frame where the scene leaves him in sight. The rest is not drawn before it is scrolled to. */
  async function drawnWall() {
    const onScreen = (el) => { const r = el?.offsetParent && el.getBoundingClientRect(); return r && r.top < innerHeight && r.bottom > 0; };
    const right = (scene, shown) => shown && said(shown.shot.scene) === said(scene) && (shown.still || (scene.layout === 'takeover' && !shown.shot.window));
    const late = () => entries().filter(({card, placed}) => placed.ok && onScreen(slot(card.key)) && !right(placed.scene, director.shown(card.key)));
    if (!await until(() => !late().length, 40000)) throw new Error(`never drawn: ${late().map(({card}) => card.key).join(' ')}`);
    await document.fonts.ready; await still(() => entries().map(({card}) => slot(card.key)?.innerHTML.length ?? 0).join());
  }
  /** Writes in the box and waits for the drawn answer. With `list`, exactly these cards are on the wall, each with its limit; without it, those of the file. */
  async function write(text, choice = {}, list = null) {
    const answer = async (draft) => { const before = director.getState().wall; session.write(draft); if (!await until(() => { const {wall} = director.getState(); return wall && wall.content !== before?.content; }, 40000)) throw new Error('the wall did not answer the new words'); };
    const known = said(session.getState().draft) === said({text, choice}), {style} = store.getSnapshot().manifest, next = list ?? file[style], other = said(limits[style]) !== said(next);
    director.general(true); limits[style] = next;
    if (known && other) await answer({text: `${text} `, choice});
    if (!known || other) await answer({text, choice});
    await turn(); await drawnWall();
  }
  /** The usable cards a creator sees without scrolling, and whether each of them shows the words now in the box. */
  const inSight = () => { const panel = document.querySelector('.rv-panel-body')?.getBoundingClientRect(), top = document.querySelector('.lb-top')?.getBoundingClientRect().bottom ?? 0; return [...document.querySelectorAll('.lb-card:not(.waiting)')].filter((el) => { const r = el.getBoundingClientRect(); return el.offsetParent && r.top < panel.bottom - 20 && r.bottom > top + 20; }); };
  /** Collects what kept the page busy for longer than a blink, and says how long the longest was. */
  function busy() { let most = 0; const seen = (list) => { for (const {duration} of list) most = Math.max(most, duration); }, watch = new PerformanceObserver((list) => seen(list.getEntries())); watch.observe({entryTypes: ['longtask']}); return () => { seen(watch.takeRecords()); watch.disconnect(); return Math.round(most); }; }
  let lags = [], lastKey = 0, stood = null;
  const rect = ({x, y, width, height}) => ({x: x + scrollX, y: y + scrollY, width, height});
  let undo = null;

  window.__check = {
    wait, turn, until, drawn, slot, frameOf, preview, write,
    keys: () => cards.map(({key}) => key),
    /** What every card says and shows. With a picture of the wall, each word also brings the points it stands on. */
    async cards(picture = null) {
      const wall = picture && await pixels(picture, document.querySelector('.lb-wall').getBoundingClientRect());
      return entries().map(({card, section, state, placed}) => {
        const el = slot(card.key), frame = placed.ok && el?.offsetParent ? frameOf(el) : null, items = frame && !el.querySelector('[data-card-failed]') ? drawn(frame) : null;
        if (wall && items) colour(items, wall, frame, el.querySelector('.lb-picture'));
        return {key: card.key, section, state, why: placed.ok ? null : placed.why, words: placed.ok ? strings(placed.scene.data) : [], drawn: !placed.ok ? null : el?.querySelector('[data-card-failed]') ? 'failed' : items ?? 'empty'};
      });
    },
    /** Uses one card as its click does, and shows the scene in the preview on the frame the card rests on. */
    async click(key) {
      const {card, placed: shown} = entry(key), before = said(store.getSnapshot().manifest), start = performance.now(), placed = session.use(card);
      if (!placed.ok) return {refused: placed.why};
      await turn();
      const ms = Math.round(performance.now() - start), scene = store.getSnapshot().manifest.scenes.find(({id}) => id === placed.scene.id);
      undo = before; store.seek(library.view());
      // The preview is ready when it shows as many words as the card and, where the scene leaves the creator in sight, his film stands on the frame.
      const wanted = drawn(frameOf(slot(key))).length, film = (frame) => { const all = [...frame.querySelectorAll('video')]; return (all.length || scene.layout === 'takeover') && !all.some((v) => v.seeking || v.readyState < 2); };
      const ready = (frame) => frame && film(frame) && drawn(frame).filter((item) => !item.caption).length >= wanted, late = !await until(() => ready(preview()), 20000);
      await still(() => { const frame = preview(); return ready(frame) ? String(frame.innerHTML.length) : ''; });
      return {ms, late, same: said(scene) === said(shown.scene), drawn: drawn(preview())};
    },
    /** Puts the scene back; true when the edit is again what it was before the click. */
    async back() { session.back(); const same = said(store.getSnapshot().manifest) === undo; await drawnWall(); return same; },
    /** The window of the frame a card shows, in the card and in the preview. Whole points of the screen, because a screenshot is cut on them. */
    windows(key) {
      const picture = slot(key).querySelector('.lb-picture').getBoundingClientRect(), own = frameOf(slot(key)).getBoundingClientRect(), video = preview().getBoundingClientRect(), k = video.width / own.width;
      const x = Math.ceil(picture.x), y = Math.ceil(picture.y), width = Math.floor(picture.right) - x, height = Math.floor(picture.bottom) - y;
      return {card: rect({x, y, width, height}), preview: rect({x: Math.round(video.x + (x - own.x) * k), y: Math.round(video.y + (y - own.y) * k), width: Math.round(width * k), height: Math.round(height * k)})};
    },
    /** The drawn words of the video on the frame it rests on, with the points of its picture. */
    async video(picture, frame = preview()) { const points = await pixels(picture, frame.getBoundingClientRect()); return colour(drawn(frame), points, frame); },
    frame: () => rect(preview().getBoundingClientRect()),
    bare: (on) => { document.documentElement.classList.toggle('check-bare', on); },
    wall: () => rect(document.querySelector('.lb-wall').getBoundingClientRect()),
    /**
     * How much two pictures differ: the share of points whose colour is nowhere near them in the other picture. One point aside is near, because the two
     * stand on the screen in slightly different sizes. The edges are left out, where a card has a border and round corners.
     */
    async differ(a, b, colour = 24) {
      const w = 135, h = 180, read = async (data) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], {type: 'image/png'})), pen = new OffscreenCanvas(w, h).getContext('2d');
        pen.drawImage(image, 0, 0, w, h); image.close(); return pen.getImageData(0, 0, w, h).data;
      };
      const far = (one, i, two, j) => Math.max(Math.abs(one[i] - two[j]), Math.abs(one[i + 1] - two[j + 1]), Math.abs(one[i + 2] - two[j + 2])) > colour;
      const missing = (one, two) => {
        let off = 0, all = 0;
        for (let y = 7; y < h - 7; y += 1) for (let x = 7; x < w - 7; x += 1) {
          const i = (y * w + x) * 4; let lost = true;
          for (let dy = -1; lost && dy <= 1; dy += 1) for (let dx = -1; lost && dx <= 1; dx += 1) lost = far(one, i, two, i + (dy * w + dx) * 4);
          all += 1; if (lost) off += 1;
        }
        return off / all;
      };
      const one = await read(a), two = await read(b); return Math.max(missing(one, two), missing(two, one));
    },
    /**
     * What the editor's page still gives the film. An element without a style of its own must look the same in a card, in the preview and on the body,
     * where text is measured, as it does on the bare page an export is drawn on.
     */
    async page() {
      const frame = Object.assign(document.createElement('iframe'), {srcdoc: '<!doctype html><html lang="en"><style>* { box-sizing: border-box } body { margin: 0 }</style><body></body></html>'}); // Remotion's own two rules
      frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:1080px;height:1920px';
      const loaded = new Promise((done) => frame.addEventListener('load', done, {once: true})); document.body.append(frame); await loaded;
      // The pointer is the editor's business, a margin that is not a length is worked out from the room around it, and an animation library may leave notes on any element.
      const skip = /^(cursor|pointer-events|user-select|-webkit-user-select|touch-action|perspective-origin|transform-origin|--.*)$/;
      const made = (name, doc) => { const [tag] = name.split('::'), el = /^(svg|rect|text)$/.test(tag) ? doc.createElementNS('http://www.w3.org/2000/svg', tag) : doc.createElement(tag); if (/^(img|video|canvas|svg)$/.test(tag)) { el.setAttribute('width', 40); el.setAttribute('height', 20); } return el; };
      /** Each element on its own: in a box of one size inside the film, and straight on the body, as a measured word is. */
      const read = (host, tags, alone) => {
        const doc = host.ownerDocument, box = doc.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:500px;height:500px;visibility:hidden'; if (!alone) host.append(box);
        const styles = tags.map((tag) => { const el = made(tag, doc); (alone ? host : box).append(el); const style = doc.defaultView.getComputedStyle(el, /::.*/.exec(tag)?.[0]), all = Object.fromEntries([...style].filter((name) => !skip.test(name)).map((name) => [name, style.getPropertyValue(name)])); el.remove(); return all; });
        box.remove(); return styles;
      };
      const TAGS = ['div', 'div::before', 'span::after', 'span', 'p', 'h1', 'h3', 'a', 'b', 'strong', 'em', 'small', 'sub', 'code', 'pre', 'ul', 'li', 'table', 'td', 'hr', 'button', 'input', 'bdi', 'img', 'video', 'canvas', 'svg', 'rect', 'text'];
      const film = (frame) => frame?.querySelector('.rv-film > *') ?? frame, card = document.querySelector('.lb-picture [data-card-scene]')?.closest('.lb-card');
      const places = {card: card && film(frameOf(card)), preview: film(preview()), body: document.body}, out = [];
      for (const [name, host] of Object.entries(places)) {
        if (!host) { out.push({place: name, tag: '', name: 'missing', here: '', bare: ''}); continue; }
        const alone = name === 'body', tags = alone ? ['span'] : TAGS, here = read(host, tags, alone), bare = read(frame.contentDocument.body, tags, alone);
        tags.forEach((tag, i) => { for (const key of Object.keys(bare[i])) if (here[i][key] !== bare[i][key]) out.push({place: name, tag, name: key, here: here[i][key], bare: bare[i][key]}); });
      }
      frame.remove(); return out;
    },
    /** Leaves the tab and opens it again: until every card in sight is drawn, and the longest single drawing. */
    async opening() {
      const tabs = [...document.querySelectorAll('.rv-tabs button')], own = tabs.find((tab) => tab.textContent.trim() === 'مكتبة المشاهد');
      tabs.find((tab) => tab !== own).click(); await wait(500);
      const longest = busy(), start = performance.now(); own.click();
      if (!await until(() => { const all = inSight(); return all.length && all.every((el) => el.querySelector('[data-card-scene]')); }, 30000, 8)) throw new Error('the opened wall was never drawn');
      return {open: Math.round(performance.now() - start), first: longest()};
    },
    /** From here on every letter typed in the box says how long it kept the page from its next picture. */
    listen() {
      const box = document.querySelector('.lb-text'); box.focus(); box.setSelectionRange(box.value.length, box.value.length); lags = [];
      box.addEventListener('input', () => { const at = lastKey = performance.now(); stood = director.getState().wall?.content; requestAnimationFrame(() => setTimeout(() => lags.push(performance.now() - at))); });
    },
    heard: () => lags.splice(0).sort((a, b) => a - b).map(Math.round),
    /** Called right after the last letter: until every card in sight shows it, and the longest single drawing. */
    async answered() {
      const longest = busy(), fresh = (el) => { const key = el.dataset.card, {placed} = entry(key) ?? {}; return placed?.ok && said(director.shown(key)?.shot.scene) === said(placed.scene); };
      const done = () => { const {wall} = director.getState(), all = inSight(); return wall && wall.content !== stood && all.length && all.every(fresh); };
      if (!await until(done, 30000, 8)) throw new Error('the new words were never drawn');
      return {words: Math.round(performance.now() - lastKey), redraw: longest()};
    },
    usable: () => inSight().map((el) => el.dataset.card),
    /** WebGL canvases inside the tab, and contexts the page lost. */
    gl: () => ({cards: window.__gl.alive.map((ref) => ref.deref()).filter((canvas) => canvas?.closest('.lb')).length, lost: window.__gl.lost}),
    errors: () => window.__errors.splice(0),
  };
}

/** Runs before the editor does: counts WebGL canvases and keeps every error the page reports. */
export function watchPage() {
  const get = HTMLCanvasElement.prototype.getContext, seen = new WeakSet();
  window.__gl = {alive: [], lost: 0}; window.__errors = [];
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    const context = get.call(this, kind, options);
    if (context && /webgl/.test(kind) && !seen.has(this)) { seen.add(this); window.__gl.alive.push(new WeakRef(this)); this.addEventListener('webglcontextlost', () => { window.__gl.lost += 1; }); }
    return context;
  };
  addEventListener('error', (event) => { if (event.message) window.__errors.push(event.message); }); addEventListener('unhandledrejection', (event) => window.__errors.push(String(event.reason?.message ?? event.reason)));
  const say = console.error; console.error = (...parts) => { window.__errors.push(parts.map((part) => part?.message ?? String(part)).join(' ').slice(0, 300)); say.apply(console, parts); };
}
