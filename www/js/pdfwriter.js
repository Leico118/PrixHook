/* PrixHook — fabrication du PDF sans bibliothèque :
   - le fond de chaque page (images, formes) en JPEG ;
   - tout le texte en VECTORIEL avec la police Fnac (net à n'importe quelle taille d'impression).
   Le texte est capté pendant le dessin de la page (fillText) au lieu d'être peint dans l'image. */
window.PH = window.PH || {};

PH.pdfw = (function () {
  const MM = 72 / 25.4;

  /* ---------- Lecture minimale d'une police TrueType : cmap (format 4/12), largeurs, métriques ---------- */
  function parseTTF(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = dv.getUint16(4);
    const tables = {};
    for (let i = 0; i < n; i++) {
      const o = 12 + i * 16;
      const tag = String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
      tables[tag] = { off: dv.getUint32(o + 8), len: dv.getUint32(o + 12) };
    }
    const head = tables.head.off, hhea = tables.hhea.off;
    const upem = dv.getUint16(head + 18);
    const bbox = [dv.getInt16(head + 36), dv.getInt16(head + 38), dv.getInt16(head + 40), dv.getInt16(head + 42)];
    const ascent = dv.getInt16(hhea + 4), descent = dv.getInt16(hhea + 6);
    const nh = dv.getUint16(hhea + 34);
    const hm = tables.hmtx.off;
    const adv = gid => dv.getUint16(hm + 4 * Math.min(gid, nh - 1));
    /* cmap */
    const cm = tables.cmap.off;
    const map = new Map();
    const nsub = dv.getUint16(cm + 2);
    let best = null;
    for (let i = 0; i < nsub; i++) {
      const pid = dv.getUint16(cm + 4 + i * 8), eid = dv.getUint16(cm + 6 + i * 8), off = dv.getUint32(cm + 8 + i * 8);
      const fmt = dv.getUint16(cm + off);
      if ((pid === 3 && (eid === 1 || eid === 10)) || pid === 0) {
        if (!best || fmt === 12) best = { off: cm + off, fmt };
      }
    }
    if (best && best.fmt === 4) {
      const o = best.off, segX2 = dv.getUint16(o + 6), seg = segX2 / 2;
      const ends = o + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < seg; s++) {
        const end = dv.getUint16(ends + s * 2), start = dv.getUint16(starts + s * 2);
        const delta = dv.getInt16(deltas + s * 2), ro = dv.getUint16(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g;
          if (ro === 0) g = (c + delta) & 0xffff;
          else {
            const ga = ranges + s * 2 + ro + (c - start) * 2;
            g = dv.getUint16(ga);
            if (g) g = (g + delta) & 0xffff;
          }
          if (g) map.set(c, g);
        }
      }
    } else if (best && best.fmt === 12) {
      const o = best.off, ng = dv.getUint32(o + 12);
      for (let i = 0; i < ng; i++) {
        const sc = dv.getUint32(o + 16 + i * 12), ec = dv.getUint32(o + 20 + i * 12), sg = dv.getUint32(o + 24 + i * 12);
        for (let c = sc; c <= ec; c++) map.set(c, sg + c - sc);
      }
    }
    return { bytes, upem, bbox, ascent, descent, adv, map };
  }

  function parseRange(r) {
    return String(r || '').split(',').map(p => {
      const m = p.trim().match(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/i);
      if (!m) return null;
      const a = parseInt(m[1], 16);
      return [a, m[2] ? parseInt(m[2], 16) : a];
    }).filter(Boolean);
  }

  /* ---------- Polices disponibles pour le texte vectoriel ---------- */
  let fonts = null;   /* [{ id, family, weight, ranges, ttf }] */
  const POPPINS = [["poppins-bold.ttf", 700, "U+0020, U+0022, U+0024, U+0027, U+002B, U+002D-0039, U+0041-005A, U+005F, U+00C9, U+2013"], ["poppins-regular.ttf", 400, "U+0020, U+002D-002E, U+0030-0039, U+0041-0045, U+0048-0049, U+004B-004E, U+0052-0054, U+0056, U+0061, U+0064, U+0069, U+006C, U+0074-0075, U+00C9, U+00E9"], ["poppins-light.ttf", 300, "U+0020, U+002D-002E, U+0030-0039, U+0041-0045, U+0048-0049, U+004B-004E, U+0052-0054, U+00C9, U+2013"], ["poppins-light2.ttf", 300, "U+004F"]];
  async function loadFonts() {
    if (fonts) return fonts;
    fonts = [];
    const faces = PH.fontpack ? PH.fontpack.faces() : [];
    faces.forEach((f, i) => {
      try { fonts.push({ id: 'G' + i, family: 'PHGilroy', weight: +f.w, ranges: parseRange(f.r), ttf: parseTTF(f.bytes) }); }
      catch (e) { /* police illisible : ce texte restera dans l'image */ }
    });
    for (const [file, w, r, fam] of POPPINS) {
      try {
        const res = await fetch('fonts/' + file);
        if (res.ok) fonts.push({ id: 'P' + fonts.length, family: fam || 'PHPoppins', weight: w, ranges: parseRange(r), ttf: parseTTF(new Uint8Array(await res.arrayBuffer())) });
      } catch (e) { /* sans Poppins : texte dans l'image */ }
    }
    try {
      const r = await fetch('fonts/serif-bold.ttf');
      if (r.ok) fonts.push({ id: 'S0', family: 'PHSerifBold', weight: 700, ranges: null, ttf: parseTTF(new Uint8Array(await r.arrayBuffer())) });
    } catch (e) { /* sans police serif : centimes dans l'image */ }
    return fonts;
  }
  function reset() { fonts = null; }

  function fontFor(family, weight, code) {
    for (const f of fonts) {
      if (f.family !== family || f.weight !== weight) continue;
      if (f.ranges && !f.ranges.some(([a, b]) => code >= a && code <= b)) continue;
      if (f.ttf.map.has(code)) return f;
    }
    return null;
  }

  /* ---------- Capture du texte pendant le dessin d'une page ---------- */
  const colorCanvas = document.createElement('canvas').getContext('2d');
  function rgb(style) {
    colorCanvas.fillStyle = '#000';
    colorCanvas.fillStyle = style;
    const s = colorCanvas.fillStyle;
    if (s[0] === '#') return [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
    const m = s.match(/[\d.]+/g) || [0, 0, 0];
    return [m[0] / 255, m[1] / 255, m[2] / 255];
  }

  function parseFont(f) {
    const m = String(f).match(/^\s*(?:(?:italic|oblique|normal)\s+)?(?:(\d{3}|bold|normal)\s+)?([\d.]+)px\s+(.+)$/);
    if (!m) return null;
    const w = m[1] === 'bold' ? 700 : m[1] && m[1] !== 'normal' ? +m[1] : 400;
    const fam = m[3].split(',')[0].trim().replace(/^["']|["']$/g, '');
    return { w, size: +m[2], fam };
  }

  /* Renvoie un enregistreur à passer à PH.render.drawPage */
  function recorder(pxPerMm) {
    const runs = [];
    return {
      runs,
      /* appelé à la place de fillText ; true = texte pris en vectoriel (ne pas le peindre) */
      capture(ctx, text, x, y) {
        text = String(text);
        if (!text) return true;
        const f = parseFont(ctx.font);
        if (!f || (f.fam !== 'PHGilroy' && f.fam !== 'PHSerifBold' && f.fam !== 'PHPoppins' && f.fam !== 'PHInter')) return false;
        const glyphs = [];
        for (const ch of text) {
          const fo = fontFor(f.fam, f.w, ch.codePointAt(0));
          if (!fo) return false;          /* caractère absent de la police : laissé dans l'image */
          glyphs.push({ ch, fo });
        }
        const m = ctx.getTransform();
        if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return false;   /* texte tourné : image */
        const k = m.a / pxPerMm;
        const total = ctx.measureText(text).width;
        let x0 = x;
        const a = ctx.textAlign;
        if (a === 'right' || a === 'end') x0 = x - total;
        else if (a === 'center') x0 = x - total / 2;
        let prefix = '';
        const color = rgb(ctx.fillStyle);
        const size = f.size * k;           /* mm */
        const yy = (m.d * y + m.f) / pxPerMm;
        for (const g of glyphs) {
          const xx = (m.a * (x0 + (prefix ? ctx.measureText(prefix).width : 0)) + m.e) / pxPerMm;
          prefix += g.ch;
          runs.push({ fo: g.fo, gid: g.fo.ttf.map.get(g.ch.codePointAt(0)), x: xx, y: yy, size, color });
        }
        return true;
      }
    };
  }

  /* ---------- Images des modèles : intégrées telles quelles (pas de recompression ni de flou) ---------- */
  const imgCache = new Map();   /* src → { w, h, filter, data, smask } */
  async function deflate(u8) {
    const cs = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(cs).arrayBuffer());
  }
  async function prepareImage(img) {
    if (!img || !img.src || imgCache.has(img.src)) return;
    const w = img.naturalWidth, h = img.naturalHeight;
    if (/\.jpe?g(\?|$)/i.test(img.src)) {
      const r = await fetch(img.src);
      imgCache.set(img.src, { w, h, filter: 'DCTDecode', data: new Uint8Array(await r.arrayBuffer()) });
      return;
    }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const px = x.getImageData(0, 0, w, h).data;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; }
    imgCache.set(img.src, { w, h, filter: 'FlateDecode', data: await deflate(rgb) });
  }
  async function prepareImages() {
    if (typeof CompressionStream === 'undefined') return false;
    for (const im of PH.render.templateImages()) {
      try { await prepareImage(im); } catch (e) { /* image restée hors PDF vectoriel */ }
    }
    return true;
  }

  /* ---------- Contexte « canvas » qui écrit du PDF vectoriel (unités : mm, origine en haut à gauche) ---------- */
  const measurer = document.createElement('canvas').getContext('2d');
  function vectorPage() {
    let ops = '';
    const imgs = new Set();
    const runsFonts = [];
    let path = '';
    let m = [1, 0, 0, 1, 0, 0];   /* transformation courante (pour la couche de secours) */
    const stack = [];
    const st = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', font: '10px sans-serif',
      textAlign: 'start', textBaseline: 'alphabetic', dash: [] };
    let fallback = null;   /* canvas pour le texte impossible à mettre en vectoriel */
    const N = v => (Math.round(v * 10000) / 10000).toString();
    const col = c => rgb(c).map(N).join(' ');
    const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    const FB = 300 / 25.4;
    function fb() {
      if (!fallback) {
        const c = document.createElement('canvas');
        c.width = Math.round(210 * FB); c.height = Math.round(297 * FB);
        fallback = c.getContext('2d');
      }
      fallback.setTransform(m[0] * FB, m[1] * FB, m[2] * FB, m[3] * FB, m[4] * FB, m[5] * FB);
      fallback.font = st.font; fallback.fillStyle = st.fillStyle; fallback.textAlign = st.textAlign; fallback.textBaseline = st.textBaseline;
      return fallback;
    }
    const ctx = {
      get fillStyle() { return st.fillStyle; }, set fillStyle(v) { st.fillStyle = v; },
      get strokeStyle() { return st.strokeStyle; }, set strokeStyle(v) { st.strokeStyle = v; },
      get lineWidth() { return st.lineWidth; }, set lineWidth(v) { st.lineWidth = v; },
      get lineCap() { return st.lineCap; }, set lineCap(v) { st.lineCap = v; },
      get font() { return st.font; }, set font(v) { st.font = v; measurer.font = v; st.font = measurer.font; },
      get textAlign() { return st.textAlign; }, set textAlign(v) { st.textAlign = v; },
      get textBaseline() { return st.textBaseline; }, set textBaseline(v) { st.textBaseline = v; },
      lineJoin: 'miter', globalAlpha: 1, fontKerning: 'auto',
      save() { stack.push({ ...st, dash: st.dash.slice(), m: m.slice() }); ops += 'q\n'; },
      restore() { const s = stack.pop(); if (s) { m = s.m; delete s.m; Object.assign(st, s); measurer.font = st.font; } ops += 'Q\n'; },
      translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); ops += `1 0 0 1 ${N(x)} ${N(y)} cm\n`; },
      scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); ops += `${N(x)} 0 0 ${N(y)} 0 0 cm\n`; },
      setLineDash(d) { st.dash = (d || []).slice(); },
      getTransform() { return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; },
      measureText(t) { return { width: measure(String(t)) }; },
      fillRect(x, y, w, h) { ops += `${col(st.fillStyle)} rg ${N(x)} ${N(y)} ${N(w)} ${N(h)} re f\n`; },
      strokeRect(x, y, w, h) { ops += `${strokeState()}${N(x)} ${N(y)} ${N(w)} ${N(h)} re S\n`; },
      beginPath() { path = ''; },
      moveTo(x, y) { path += `${N(x)} ${N(y)} m `; },
      lineTo(x, y) { path += `${N(x)} ${N(y)} l `; },
      arcTo(x1, y1, x2, y2) { path += `${N(x1)} ${N(y1)} l `; },
      bezierCurveTo(a, b, c, d, e, f) { path += `${N(a)} ${N(b)} ${N(c)} ${N(d)} ${N(e)} ${N(f)} c `; },
      closePath() { path += 'h '; },
      rect(x, y, w, h) { path += `${N(x)} ${N(y)} ${N(w)} ${N(h)} re `; },
      fill() { ops += `${col(st.fillStyle)} rg ${path}f\n`; },
      stroke() { ops += `${strokeState()}${path}S\n`; },
      clip() { ops += `${path}W n\n`; },
      drawImage(img, a, b, c, d, e, f, g, h) {
        const I = img && imgCache.get(img.src);
        if (!I) { const x = fb(); x.drawImage.apply(x, arguments); return; }
        imgs.add(img.src);
        const name = '/I' + [...imgCache.keys()].indexOf(img.src);
        let sx = 0, sy = 0, sw = I.w, sh = I.h, dx = a, dy = b, dw = c, dh = d;
        if (e !== undefined) { sx = a; sy = b; sw = c; sh = d; dx = e; dy = f; dw = g; dh = h; }
        const kx = dw / sw, ky = dh / sh;
        const X = dx - sx * kx, Y = dy - sy * ky, W = I.w * kx, H = I.h * ky;
        ops += `q ${N(dx)} ${N(dy)} ${N(dw)} ${N(dh)} re W n ${N(W)} 0 0 ${N(-H)} ${N(X)} ${N(Y + H)} cm ${name} Do Q\n`;
      },
      fillText(text, x, y) {
        text = String(text);
        if (!text) return;
        const f = parseFont(st.font);
        const ok = f && (f.fam === 'PHGilroy' || f.fam === 'PHSerifBold' || f.fam === 'PHPoppins' || f.fam === 'PHInter') && st.textBaseline === 'alphabetic';
        const glyphs = [];
        if (ok) {
          for (const ch of text) {
            if (ch === ' ' && f.fam === 'PHGilroy') { glyphs.push({ ch, fo: null }); continue; }
            const fo = fontFor(f.fam, f.w, ch.codePointAt(0));
            if (!fo) { glyphs.length = 0; break; }
            glyphs.push({ ch, fo });
          }
          if (glyphs.length && glyphs.every(g => !g.fo)) return;   /* que des espaces */
        }
        if (!glyphs.length) { fb().fillText(text, x, y); return; }
        const total = measure(text);
        let x0 = x;
        if (st.textAlign === 'right' || st.textAlign === 'end') x0 = x - total;
        else if (st.textAlign === 'center') x0 = x - total / 2;
        let prefix = '';
        let t = `BT ${col(st.fillStyle)} rg\n`;
        for (const g of glyphs) {
          const xx = x0 + (prefix ? measure(prefix) : 0);
          prefix += g.ch;
          if (!g.fo) continue;
          const gid = g.fo.ttf.map.get(g.ch.codePointAt(0));
          runsFonts.push({ fo: g.fo, gid });
          t += `/${g.fo.id} ${N(f.size)} Tf 1 0 0 -1 ${N(xx)} ${N(y)} Tm <${gid.toString(16).padStart(4, '0').toUpperCase()}> Tj\n`;
        }
        ops += t + 'ET\n';
      }
    };
    /* largeur exacte : avances de la police (comme dans le PDF) ; sinon mesure du navigateur ×100 (précise) */
    function measure(text) {
      const f = parseFont(st.font);
      if (f && (f.fam === 'PHGilroy' || f.fam === 'PHSerifBold' || f.fam === 'PHPoppins' || f.fam === 'PHInter')) {
        let w = 0, ok = true;
        for (const ch of text) {
          if (ch === ' ' && f.fam === 'PHGilroy') { w += (PH.kernSpace[f.w] || 0.27) * f.size; continue; }
          const fo = fontFor(f.fam, f.w, ch.codePointAt(0));
          if (!fo) { ok = false; break; }
          w += fo.ttf.adv(fo.ttf.map.get(ch.codePointAt(0))) / fo.ttf.upem * f.size;
        }
        if (ok) return w;
      }
      if (!f) { measurer.font = st.font; return measurer.measureText(text).width; }
      measurer.font = st.font.replace(/([\d.]+)px/, (m0, v) => (v * 100) + 'px');
      return measurer.measureText(text).width / 100;
    }
    function strokeState() {
      const cap = st.lineCap === 'round' ? 1 : st.lineCap === 'square' ? 2 : 0;
      return `${col(st.strokeStyle)} RG ${N(st.lineWidth)} w ${cap} J [${st.dash.map(N).join(' ')}] 0 d `;
    }
    return {
      ctx,
      async finish() {
        let fbImg = null;
        if (fallback) {
          const c = fallback.canvas, w = c.width, h = c.height;
          const px = fallback.getImageData(0, 0, w, h).data;
          const rgbA = new Uint8Array(w * h * 3), al = new Uint8Array(w * h);
          for (let i = 0, j = 0, k = 0; i < px.length; i += 4, j += 3, k++) {
            rgbA[j] = px[i]; rgbA[j + 1] = px[i + 1]; rgbA[j + 2] = px[i + 2]; al[k] = px[i + 3];
          }
          fbImg = { w, h, data: await deflate(rgbA), alpha: await deflate(al) };
          c.width = 0; c.height = 0;
        }
        return { ops, imgs, runsFonts, fbImg };
      }
    };
  }

  /* ---------- Écriture du PDF ---------- */
  const enc = new TextEncoder();
  function b64ToBytes(b64) {
    const s = atob(b64);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  const num = v => (Math.round(v * 1000) / 1000).toString();

  function create() {
    const pages = [];          /* { kind:'raster', jpeg, w, h, runs } | { kind:'vector', ops, imgs, fbImg } */
    const used = new Map();    /* font id → { fo, gids:Set } */
    const useFont = (fo, gid) => {
      if (!used.has(fo.id)) used.set(fo.id, { fo, gids: new Set() });
      used.get(fo.id).gids.add(gid);
    };
    return {
      bytes: 0,
      addPage(jpegDataUrl, w, h, runs) {
        const jpeg = b64ToBytes(jpegDataUrl.slice(jpegDataUrl.indexOf(',') + 1));
        pages.push({ kind: 'raster', jpeg, w, h, runs: runs || [] });
        (runs || []).forEach(r => useFont(r.fo, r.gid));
        this.bytes += jpeg.length;
      },
      addVector(v) {
        pages.push({ kind: 'vector', ops: v.ops, imgs: v.imgs, fbImg: v.fbImg });
        v.runsFonts.forEach(r => useFont(r.fo, r.gid));
        this.bytes += v.ops.length + (v.fbImg ? v.fbImg.data.length + v.fbImg.alpha.length : 0);
        v.imgs.forEach(src => { if (!this._imgs) this._imgs = new Set(); if (!this._imgs.has(src)) { this._imgs.add(src); this.bytes += imgCache.get(src).data.length; } });
      },
      output() {
        const parts = [];
        let pos = 0;
        const offs = [];
        const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.length; };
        let nobj = 0;
        const reserve = () => ++nobj;
        const obj = (id, body, stream) => {
          offs[id] = pos;
          if (stream) {
            push(`${id} 0 obj\n${body.replace(/>>\s*$/, '')}/Length ${stream.length}>>\nstream\n`);
            push(stream);
            push('\nendstream\nendobj\n');
          } else push(`${id} 0 obj\n${body}\nendobj\n`);
        };
        push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
        const catalog = reserve(), pagesId = reserve();
        const fontRefs = {};
        used.forEach(({ fo, gids }, id) => {
          const t = fo.ttf, sc = 1000 / t.upem;
          const f0 = reserve(), cid = reserve(), desc = reserve(), file = reserve();
          fontRefs[id] = f0;
          const name = 'PH' + id + '+' + fo.family + fo.weight;
          const W = [...gids].sort((a, b) => a - b).map(g => `${g} [${Math.round(t.adv(g) * sc)}]`).join(' ');
          obj(f0, `<</Type/Font/Subtype/Type0/BaseFont/${name}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]>>`);
          obj(cid, `<</Type/Font/Subtype/CIDFontType2/BaseFont/${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/CIDToGIDMap/Identity/W[${W}]>>`);
          obj(desc, `<</Type/FontDescriptor/FontName/${name}/Flags 32/FontBBox[${t.bbox.map(v => Math.round(v * sc)).join(' ')}]/ItalicAngle 0/Ascent ${Math.round(t.ascent * sc)}/Descent ${Math.round(t.descent * sc)}/CapHeight ${Math.round(t.ascent * sc * 0.7)}/StemV 80/FontFile2 ${file} 0 R>>`);
          obj(file, `<</Length1 ${t.bytes.length}>>`, t.bytes);
        });
        const fontDict = Object.entries(fontRefs).map(([id, ref]) => `/${id} ${ref} 0 R`).join('');
        /* images des modèles : une seule fois pour tout le PDF */
        const imgRefs = {};
        const allSrc = [...imgCache.keys()];
        pages.forEach(p => { if (p.kind === 'vector') p.imgs.forEach(src => { if (!imgRefs[src]) imgRefs[src] = 0; }); });
        Object.keys(imgRefs).forEach(src => {
          const I = imgCache.get(src), id = reserve();
          imgRefs[src] = id;
          obj(id, `<</Type/XObject/Subtype/Image/Width ${I.w}/Height ${I.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/${I.filter}>>`, I.data);
        });
        const xoAll = Object.entries(imgRefs).map(([src, id]) => `/I${allSrc.indexOf(src)} ${id} 0 R`).join('');
        const pageIds = [];
        pages.forEach(p => {
          const cont = reserve(), pg = reserve();
          pageIds.push(pg);
          let c, xo = '';
          if (p.kind === 'raster') {
            const img = reserve();
            obj(img, `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode>>`, p.jpeg);
            xo = `/Im0 ${img} 0 R`;
            c = `q ${num(210 * MM)} 0 0 ${num(297 * MM)} 0 0 cm /Im0 Do Q\n`;
            p.runs.forEach(r => {
              const g = r.gid.toString(16).padStart(4, '0').toUpperCase();
              c += `BT ${r.color.map(num).join(' ')} rg /${r.fo.id} ${num(r.size * MM)} Tf 1 0 0 1 ${num(r.x * MM)} ${num((297 - r.y) * MM)} Tm <${g}> Tj ET\n`;
            });
          } else {
            xo = xoAll;
            /* repère en mm, y vers le bas, comme le canvas */
            c = `q ${num(MM)} 0 0 ${num(-MM)} 0 ${num(297 * MM)} cm\n` + p.ops + 'Q\n';
            if (p.fbImg) {
              const sm = reserve(), im = reserve();
              obj(sm, `<</Type/XObject/Subtype/Image/Width ${p.fbImg.w}/Height ${p.fbImg.h}/ColorSpace/DeviceGray/BitsPerComponent 8/Filter/FlateDecode>>`, p.fbImg.alpha);
              obj(im, `<</Type/XObject/Subtype/Image/Width ${p.fbImg.w}/Height ${p.fbImg.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode/SMask ${sm} 0 R>>`, p.fbImg.data);
              xo += `/Fb ${im} 0 R`;
              c += `q ${num(210 * MM)} 0 0 ${num(297 * MM)} 0 0 cm /Fb Do Q\n`;
            }
          }
          obj(cont, '<<>>', enc.encode(c));
          obj(pg, `<</Type/Page/Parent ${pagesId} 0 R/MediaBox[0 0 ${num(210 * MM)} ${num(297 * MM)}]/Resources<</XObject<<${xo}>>/Font<<${fontDict}>>>>/Contents ${cont} 0 R>>`);
        });
        obj(pagesId, `<</Type/Pages/Kids[${pageIds.map(i => i + ' 0 R').join(' ')}]/Count ${pageIds.length}>>`);
        obj(catalog, `<</Type/Catalog/Pages ${pagesId} 0 R>>`);
        const xref = pos;
        let x = `xref\n0 ${nobj + 1}\n0000000000 65535 f \n`;
        for (let i = 1; i <= nobj; i++) x += String(offs[i] || 0).padStart(10, '0') + ' 00000 n \n';
        push(x + `trailer\n<</Size ${nobj + 1}/Root ${catalog} 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
        return new Blob(parts, { type: 'application/pdf' });
      }
    };
  }

  return { loadFonts, reset, recorder, create, vectorPage, prepareImages };
})();
