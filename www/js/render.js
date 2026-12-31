/* PrixHook — dessin des hooks et des pages A4
   3 modèles :
   - std : prix standard + prix adhérent −5 % (fond gris / bloc noir), 90 × 40 mm — copie du modèle Fnac
   - bp  : bon plan (fond gris / bloc rouge), prix barré + « soit −xx.- », 90 × 40 mm — copie du modèle Fnac
   - bf  : Black Friday, 94 × 43 mm
   Tout est dessiné sur un canvas en millimètres : l'aperçu, le PDF et l'impression sont identiques. */
window.PH = window.PH || {};

PH.render = (function () {
  const P = PH.pricing;
  const A4 = { w: 210, h: 297 };
  const COLS = 2, ROWS = 6, PER_PAGE = COLS * ROWS;   /* Black Friday */
  /* Grands formats : nombre par page A4 (consignes de Lucas) */
  const LAYOUT = {
    fnac: { per: 12, cols: 2 },  /* hooks 90 × 40 : 12 par page (2 × 6) */
    long: { per: 3, cols: 1 },   /* allongés (sèche-cheveux, enceintes, imprimantes) : 3 max */
    lsol: { per: 3, cols: 1 },   /* allongés en modèle Soldes (magnet), 7 % plus grands */
    p70:  { per: 2, cols: 2 },   /* 70 × 140 : 2 côte à côte */
    p18:  { per: 1, cols: 1 },   /* 18 × 18 : 1 seule */
    noel: { per: 1, cols: 1 },   /* A4 Bon plan Noël : page entière */
    sol:  { per: 1, cols: 1 },   /* Soldes : page entière */
    s30:  { per: 1, cols: 1 },
   /* Soldes 30 × 30 : carré de 21 cm sur la page */
    bf:   { per: PER_PAGE, cols: COLS }
  };
  const FAM_ORDER = ['fnac', 'long', 'lsol', 'p70', 'p18', 'noel', 'sol', 's30', 'bf'];

  /* Taille des hooks par famille de modèle */
  const SIZE = {
    fnac: { w: 90, h: 40 },   /* std + bp (identiques aux PDF Fnac) */
    bf:   { w: 94, h: 43 }    /* Black Friday : +4 mm en largeur, +3 mm en hauteur */
  };
  const familyOf = t => (t.type === 'bf' ? 'bf' : t.fmt === 'long' && t.sol ? 'lsol' : (['long', 'p70', 'p18', 'noel', 'sol', 's30'].includes(t.fmt) ? t.fmt : 'fnac'));

  const C = { bg: '#262626', fg: '#ffffff', mute: '#bdbdbd', price: '#ececec', yellow: '#F5B800', dark: '#262626' };
  const F_HEAD = '"Archivo Black", "Arial Black", "Roboto", sans-serif';
  const F_BODY = 'Poppins, "Roboto", "Helvetica Neue", Arial, sans-serif';
  /* Police des modèles Fnac : Gilroy si ses fichiers sont fournis, sinon Outfit (la plus proche en libre) */
  const F_GIL = '"PHGilroy", "PHOutfit", "Outfit", "Poppins", Arial, sans-serif';
  const BRUSH = new Path2D('M16 16 C44 6 92 10 132 8 C168 6 200 4 212 14 C221 24 207 30 214 41 C222 53 207 59 213 70 C218 83 190 85 150 83 C110 81 62 87 30 83 C10 81 4 71 12 63 C2 57 8 47 3 39 C-1 29 6 21 16 16 Z');

  /* Fonds des modèles Fnac (extraits des PDF d'origine, 300 dpi) */
  const IMG = { std: 'img/hook-standard.png', bp: 'img/hook-bonplan.png' };
  const images = {};

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function typeOf(t) { return t.type === 'std' || t.type === 'bp' ? t.type : 'bf'; }

  function valid(t) {
    if (t.fmt === 'sol' && t.kind === 'cat') return !!t.name && P.parse(t.upto) > 0;
    const o = P.parse(t.oldPrice), n = P.parse(t.newPrice);
    switch (typeOf(t)) {
      case 'std': return n > 0;
      case 'bp': return n > 0 && (!(o > 0) || o > n);   /* prix barré facultatif */
      default: return o > 0 && n > 0;
    }
  }

  function expand(tags) {
    const out = [];
    tags.forEach(t => {
      const n = Math.max(1, Math.min(99, parseInt(t.copies, 10) || 1));
      for (let i = 0; i < n; i++) out.push(t);
    });
    return out;
  }

  /* Pages regroupées par format ; info = page « fin de promo / à part » ajoutée à la fin */
  function paginate(tags, info) {
    const groups = {};
    expand(tags.filter(valid)).forEach(t => {
      const f = familyOf(t);
      (groups[f] = groups[f] || []).push(t);
    });
    const pages = [];
    FAM_ORDER.forEach(f => {
      const all = groups[f];
      if (!all) return;
      const per = LAYOUT[f].per;
      for (let i = 0; i < all.length; i += per) pages.push({ family: f, hooks: all.slice(i, i + per) });
    });
    if (info && ((info.ended && info.ended.length) || (info.apart && info.apart.length))) {
      const lines = PH.infoPage.lines(info);
      const per = PH.infoPage.PER;
      for (let i = 0; i < lines.length; i += per) pages.push({ family: 'info', lines: lines.slice(i, i + per), info });
    }
    return pages.length ? pages : [{ family: 'fnac', hooks: [] }];
  }

  /* ---------- Outils de dessin (unités : mm) ---------- */
  /* Archivo Black n'existe qu'en 400 ; si elle n'est pas chargée, la police de secours passe en 900 */
  let headWeight = 400;
  function font(ctx, weight, sizeMm, family) {
    const w = family === F_HEAD ? headWeight : weight;
    ctx.font = `${w} ${sizeMm}px ${family}`;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Prix « entier + centimes en exposant » (Black Friday) : mesure */
  function measurePrice(ctx, v, size) {
    const s = P.split(v);
    font(ctx, 800, size, F_BODY);
    const mi = ctx.measureText(s.int);
    font(ctx, 800, size * 0.46, F_BODY);
    const mc = ctx.measureText(s.cents);
    const gap = size * 0.05;
    return { s, size, wInt: mi.width, wC: mc.width, gap, w: mi.width + gap + mc.width,
             asc: mi.actualBoundingBoxAscent || size * 0.7, ascC: mc.actualBoundingBoxAscent || size * 0.46 * 0.7 };
  }

  function drawPrice(ctx, m, x, base, color) {
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    font(ctx, 800, m.size, F_BODY);
    PH.kt.fill(ctx, m.s.int, x, base);
    font(ctx, 800, m.size * 0.46, F_BODY);
    const cb = base - m.asc + m.ascC;
    PH.kt.fill(ctx, m.s.cents, x + m.wInt + m.gap, cb);
  }

  /* Coupe un texte en lignes et réduit la police jusqu'à tenir (maxLines lignes de maxW) */
  function wrapFit(ctx, text, maxW, maxLines, startSize, minSize, setFont) {
    const words = String(text || '').toUpperCase().split(/\s+/).filter(Boolean);
    for (let size = startSize; size >= minSize - 1e-6; size -= 0.05) {
      setFont(size);
      const lines = [];
      let cur = '';
      let ok = true;
      for (const w of words) {
        const test = cur ? cur + ' ' + w : w;
        if (PH.kt.width(ctx, test) <= maxW) cur = test;
        else {
          if (!cur || PH.kt.width(ctx, w) > maxW) { ok = false; break; }
          lines.push(cur);
          cur = w;
        }
      }
      if (cur) lines.push(cur);
      if (ok && lines.length <= maxLines) return { size, lines };
    }
    setFont(minSize);
    /* dernier recours : on coupe ce qui dépasse */
    const lines = [];
    let cur = '';
    words.forEach(w => {
      const test = cur ? cur + ' ' + w : w;
      if (PH.kt.width(ctx, test) <= maxW || !cur) cur = test; else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return { size: minSize, lines: lines.slice(0, maxLines) };
  }

  function fitLines(ctx, text, maxW, maxH, maxLines, startSize, minSize) {
    const r = wrapFit(ctx, text, maxW, maxLines, startSize, minSize, s => font(ctx, 800, s, F_BODY));
    const lh = r.size * 1.12;
    return { size: r.size, lines: r.lines, lh };
  }

  /* Taille max pour qu'un texte tienne dans maxW */
  function fitSize(ctx, text, size, maxW, setFont) {
    setFont(size);
    const w = PH.kt.width(ctx, text);
    if (w <= maxW) return size;
    return size * maxW / w;
  }

  /* ======================================================================
     Modèles Fnac 90 × 40 mm — positions relevées dans les PDF d'origine
     (Gilroy Regular / Bold / Heavy ; 1 pt = 0.3528 mm)
     ====================================================================== */
  const PT = 25.4 / 72;
  const gil = (ctx, w, size) => { ctx.font = `${w} ${size}px ${F_GIL}`; };

  function drawFnacBase(ctx, t, kind) {
    const W = SIZE.fnac.w, H = SIZE.fnac.h;
    const img = images[kind];
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, W, H);
    else {
      ctx.fillStyle = kind === 'bp' ? '#f6f6f6' : '#f2f1f1';
      ctx.fillRect(0, 0, W, H);
    }

    /* Nom : Gilroy Heavy 13.5 pt, aligné à gauche, 2 lignes max (réduit si trop long) */
    ctx.fillStyle = '#000';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const fit = wrapFit(ctx, t.name, 84.6, 2, 13.5 * PT, 9 * PT, s => gil(ctx, 900, s));
    gil(ctx, 900, fit.size);
    const lh = fit.size * 1.08;
    /* le haut des majuscules reste au même endroit si la police est réduite */
    const base0 = 6.615 - 0.7 * (13.5 * PT - fit.size);
    fit.lines.forEach((ln, i) => PH.kt.fill(ctx, ln, 2.535, base0 + i * lh));
  }

  /* Prix gros format : 579.- / 299.95 / 1'299.- */
  function bigTxt(v) {
    const s = P.split(v);
    return s.int + (s.cents === '–' ? '.-' : '.' + s.cents);
  }

  /* Prix avec centimes en exposant (comme le prix adhérent des PDF) : 54⁹⁵ ; prix rond : 579.-
     o = { size (mm), w, cw (graisse des centimes), x, base, align 'l'|'c'|'r', min, max } → { x, w } */
  const SUP_RATIO = 0.5, SUP_UP = 0.3765;
  /* Prix bon plan à la même taille que le prix des hooks noirs (33.75 pt) ; prix barré remonté pour laisser la place */
  const BP_SIZE = 33.75 * PT, OLD_BASE = 27.3;
  function supPrice(ctx, v, o, prefix) {
    const s = P.split(v);
    const round = s.cents === '–';
    const intTxt = (prefix || '') + s.int + (round ? '.-' : '');
    const measure = k => {
      gil(ctx, o.w, o.size * k);
      const wi = PH.kt.width(ctx, intTxt);
      let wc = 0;
      if (!round) { gil(ctx, o.cw || o.w, o.size * SUP_RATIO * k); wc = PH.kt.width(ctx, s.cents); }
      return { wi, wc, w: wi + wc };
    };
    let k = 1, m = measure(1);
    const room = (o.max ?? Infinity) - (o.min ?? -Infinity);
    if (m.w > room) { k = room / m.w; m = measure(k); }
    let x = o.align === 'r' ? o.x - m.w : o.align === 'c' ? o.x - m.w / 2 : o.x;
    if (o.max !== undefined && x + m.w > o.max) x = o.max - m.w;
    if (o.min !== undefined && x < o.min) x = o.min;
    const a = ctx.textAlign;
    ctx.textAlign = 'left';
    gil(ctx, o.w, o.size * k);
    PH.kt.fill(ctx, intTxt, x, o.base);
    if (!round) {
      gil(ctx, o.cw || o.w, o.size * SUP_RATIO * k);
      PH.kt.fill(ctx, s.cents, x + m.wi, o.base - o.size * SUP_UP * k);
    }
    ctx.textAlign = a;
    return { x, w: m.w, size: o.size * k };
  }

  /* Masque la pastille « ADHÉRENT −5 % » du fond en recopiant le fond juste à sa gauche
     img : image de fond, S : taille du cadre (mm), r : [x0, y0, x1, y1] de la pastille (mm) */
  function coverAdh(ctx, img, S, r, color) {
    const [x0, y0, x1, y1] = r;
    const w = x1 - x0, h = y1 - y0;
    if (color) { ctx.fillStyle = color; ctx.fillRect(x0, y0, w, h); return; }
    if (!img || !img.naturalWidth) { ctx.fillStyle = 'rgb(49,50,49)'; ctx.fillRect(x0, y0, w, h); return; }
    const kx = img.naturalWidth / S.w, ky = img.naturalHeight / S.h;
    ctx.drawImage(img, (x0 - w - 0.5) * kx, y0 * ky, w * kx, h * ky, x0, y0, w, h);
  }

  function drawStd(ctx, t) {
    drawFnacBase(ctx, t, 'std');
    const price = P.parse(t.newPrice);

    /* SKU + référence : Gilroy Regular 5.25 pt, centrés */
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    gil(ctx, 400, 5.25 * PT);
    if (t.sku) PH.kt.fill(ctx, String(t.sku), 76.86, 14.552);
    if (t.ref) PH.kt.fill(ctx, String(t.ref), 76.20, 17.198);

    /* Prix : Gilroy Heavy 33.75 pt, blanc, aligné à droite sur 56.36 mm */
    ctx.fillStyle = '#fff';
    supPrice(ctx, price, { size: 33.75 * PT, w: 900, x: 56.356, base: 36.512, align: 'r', min: 13.5, max: 56.356 });

    /* Article sans prix adhérent (accessoires, consommables…) : pas de pastille ni de prix −5 % */
    if (t.noAdh) { coverAdh(ctx, images.std, SIZE.fnac, [58.6, 27.0, 76.5, 30.7], 'rgb(49,50,49)'); return; }

    /* Prix adhérent −5 % : Gilroy Regular 17.25 pt + centimes Gilroy Bold 8.625 pt en exposant */
    const adh = P.member(price);
    const s = P.split(adh);
    ctx.textAlign = 'left';
    const x0 = 60.102;
    const maxW = 89 - x0;
    let k = 1;
    for (let i = 0; i < 30; i++) {
      gil(ctx, 400, 17.25 * PT * k);
      const wi = PH.kt.width(ctx, s.cents === '–' ? s.int + '.-' : s.int);
      gil(ctx, 700, 8.625 * PT * k);
      const wc = s.cents === '–' ? 0 : PH.kt.width(ctx, s.cents);
      if (wi + wc <= maxW) break;
      k *= 0.96;
    }
    gil(ctx, 400, 17.25 * PT * k);
    if (s.cents === '–') {
      PH.kt.fill(ctx, s.int + '.-', x0, 36.777);
    } else {
      PH.kt.fill(ctx, s.int, x0, 36.777);
      const wi = PH.kt.width(ctx, s.int);
      gil(ctx, 700, 8.625 * PT * k);
      PH.kt.fill(ctx, s.cents, x0 + wi, 36.777 - (36.777 - 34.486) * k);
    }
  }

  function drawBp(ctx, t) {
    drawFnacBase(ctx, t, 'bp');
    const oldP = P.parse(t.oldPrice), newP = P.parse(t.newPrice);

    /* SKU + référence : Gilroy Regular 6 pt, alignés à droite */
    ctx.fillStyle = '#000';
    ctx.textAlign = 'right';
    gil(ctx, 400, 6 * PT);
    if (t.sku) PH.kt.fill(ctx, String(t.sku), 87.577, 19.315);
    if (t.ref) PH.kt.fill(ctx, String(t.ref), 87.577, 21.961);

    ctx.fillStyle = '#fff';

    /* Sans prix barré : pas de prix barré ni de « soit −xx.- » (la tache jaune est masquée),
       le prix bon plan est centré dans le bloc rouge */
    if (!(oldP > newP)) {
      ctx.fillStyle = 'rgb(201,12,15)';
      ctx.fillRect(64.4, 27.4, 22.2, 10.2);
      ctx.fillStyle = '#fff';
      supPrice(ctx, newP, { size: BP_SIZE, w: 900, x: 57.5, base: 37.042, align: 'c', min: 27.2, max: 87.5 });
      return;
    }

    /* Ancien prix barré : Gilroy Regular 12 pt, aligné à droite sur 64.03 mm */
    const ob = supPrice(ctx, oldP, { size: 12 * PT, w: 400, x: 64.03, base: OLD_BASE, align: 'r', min: 40, max: 64.03 });
    const ow = ob.w;
    const os = ob.size;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.17;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(64.03 - ow + 0.04, OLD_BASE - 0.01 * os);
    ctx.lineTo(64.03 + 0.11, OLD_BASE - 0.70 * os);
    ctx.stroke();

    /* Nouveau prix : Gilroy Heavy 26.25 pt, centré sur 52.12 mm (entre « BON PLAN » et la tache) */
    supPrice(ctx, newP, { size: BP_SIZE, w: 900, x: 52.123, base: 37.042, align: 'c', min: 27.2, max: 64.6 });

    /* Remise « -70.- » : Gilroy Heavy 10.5 pt, centrée dans la tache */
    supPrice(ctx, Math.round((oldP - newP) * 100) / 100, { size: 10.5 * PT, w: 900, x: 74.613, base: 33.338, align: 'c', min: 66.6, max: 82.6 }, '-');
  }

  /* Hook Fnac complet, coin haut-gauche en (x, y), avec le cadre noir des PDF d'origine */
  function drawFnac(ctx, t, x, y) {
    const W = SIZE.fnac.w, H = SIZE.fnac.h;
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    if (typeOf(t) === 'bp') drawBp(ctx, t); else drawStd(ctx, t);
    ctx.restore();
    /* cadre noir 0.26 mm, à l'extérieur du hook (comme dans les PDF) */
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 0.2646;
    ctx.setLineDash([]);
    ctx.strokeRect(-0.1323, -0.1323, W + 0.2646, H + 0.2646);
    ctx.restore();
  }

  /* ======================================================================
     Black Friday 94 × 43 mm
     ====================================================================== */
  function drawHook(ctx, t, x, y) {
    const W = SIZE.bf.w, H = SIZE.bf.h;
    const dx = W - 90, dy = H - 40;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    /* fond + filet blanc */
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = C.fg;
    ctx.lineWidth = 0.35;
    ctx.strokeRect(0.7, 0.7, W - 1.4, H - 1.4);

    /* équerre jaune */
    ctx.fillStyle = C.yellow;
    ctx.fillRect(0, 0, 8, 1.6);
    ctx.fillRect(0, 0, 1.6, 6);

    /* logo BLACK FRIDAY centré dans sa pastille blanche */
    const logoH = 5, logoY = 2.1 + dy * 0.3, logoSize = 3.5;
    font(ctx, 400, logoSize, F_HEAD);
    const wB = PH.kt.width(ctx, 'BLACK'), wF = PH.kt.width(ctx, 'FRIDAY'), sp = logoSize * 0.35;
    const mL = ctx.measureText('BLACK FRIDAY');
    const pillW = wB + sp + wF + 4.4;
    const px = (W - pillW) / 2;
    ctx.fillStyle = C.fg;
    roundRect(ctx, px, logoY, pillW, logoH, 1.2);
    ctx.fill();
    const asc = mL.actualBoundingBoxAscent || logoSize * 0.72, desc = mL.actualBoundingBoxDescent || 0;
    const lb = logoY + logoH / 2 + (asc - desc) / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.dark;
    PH.kt.fill(ctx, 'BLACK', px + 2.2, lb);
    ctx.fillStyle = C.yellow;
    PH.kt.fill(ctx, 'FRIDAY', px + 2.2 + wB + sp, lb);

    /* nom du produit : 2 lignes max, centré */
    const nameTop = 7.9 + dy * 0.5, nameH = 7.4;
    const fit = fitLines(ctx, t.name, W - 8, nameH, 2, 3.6, 2.2);
    ctx.fillStyle = C.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    font(ctx, 800, fit.size, F_BODY);
    const blockH = fit.lines.length * fit.lh;
    fit.lines.forEach((ln, i) => {
      PH.kt.fill(ctx, ln, W / 2, nameTop + (nameH - blockH) / 2 + fit.lh * (i + 0.5));
    });
    ctx.textBaseline = 'alphabetic';

    /* prix : barré à gauche, prix final à droite, centrés dans la zone gauche */
    const oldP = P.parse(t.oldPrice), newP = P.parse(t.newPrice);
    const zone = { x: 2.5, w: 52 + dx, top: 16.2 + dy * 0.8, h: 19.5 };
    let sNew = 12.8, sOld = 6.2;
    let mo, mn, gap;
    for (let i = 0; i < 20; i++) {
      mo = measurePrice(ctx, oldP, sOld);
      mn = measurePrice(ctx, newP, sNew);
      gap = sNew * 0.2;
      if (mo.w + gap + mn.w <= zone.w) break;
      sNew *= 0.95; sOld *= 0.95;
    }
    const total = mo.w + gap + mn.w;
    const gx = zone.x + (zone.w - total) / 2;
    const newBase = zone.top + zone.h / 2 + mn.asc / 2;
    const oldBase = zone.top + zone.h / 2 + mo.asc / 2;
    drawPrice(ctx, mo, gx, oldBase, C.mute);
    ctx.strokeStyle = C.fg;
    ctx.lineWidth = 0.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx - 0.4, oldBase - mo.asc * 0.12);
    ctx.lineTo(gx + mo.w + 0.4, oldBase - mo.asc * 0.9);
    ctx.stroke();
    drawPrice(ctx, mn, gx + mo.w + gap, newBase, C.price);

    /* remise dans la tache jaune */
    const pct = (t.pct !== null && t.pct !== undefined && t.pct !== '') ? t.pct : P.discountPct(oldP, newP);
    const bx = 56 + dx, by = 17.2 + dy * 0.8, bw = 31, bh = 12;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(bw / 220, bh / 90);
    ctx.fillStyle = C.yellow;
    ctx.fill(BRUSH);
    ctx.restore();
    const pSize = 7.2;
    font(ctx, 400, pSize, F_HEAD);
    const txt = '−' + pct;
    const mp = ctx.measureText(txt);
    font(ctx, 400, pSize * 0.5, F_HEAD);
    const mPct = ctx.measureText('%');
    const pw = mp.width + 0.3 + mPct.width;
    const pAsc = mp.actualBoundingBoxAscent || pSize * 0.72;
    const pBase = by + bh / 2 + pAsc / 2 - 0.9;
    const px0 = bx + (bw - pw) / 2;
    ctx.fillStyle = C.dark;
    ctx.textAlign = 'left';
    font(ctx, 400, pSize, F_HEAD);
    PH.kt.fill(ctx, txt, px0, pBase);
    font(ctx, 400, pSize * 0.5, F_HEAD);
    PH.kt.fill(ctx, '%', px0 + mp.width + 0.3, pBase - pAsc + (mPct.actualBoundingBoxAscent || pSize * 0.36));

    ctx.fillStyle = C.fg;
    ctx.textAlign = 'center';
    font(ctx, 600, 2.1, F_BODY);
    PH.kt.fill(ctx, 'DE REMISE', bx + bw / 2, by + bh + 2.6);
    PH.kt.fill(ctx, 'IMMÉDIATE', bx + bw / 2, by + bh + 4.9);

    /* pied : SKU + validité */
    const foot = [t.sku ? `SKU : ${t.sku}` : '', t.validity || ''].filter(Boolean).join(' · ');
    if (foot) {
      ctx.fillStyle = C.mute;
      ctx.textAlign = 'left';
      font(ctx, 400, 1.75, F_BODY);
      let f = foot;
      while (f.length > 4 && PH.kt.width(ctx, f) > W - 6) f = f.slice(0, -2);
      if (f !== foot) f = f.replace(/\s*\S?$/, '…');
      PH.kt.fill(ctx, f, 3, H - 1.9);
    }
    ctx.restore();
  }

  /* Taille d'un emplacement selon le format */
  /* Agrandissement à l'impression, mesuré sur les affiches officielles (photos de Lucas) */
  /* [largeur, hauteur] : 70×140 = 74.66 × 159.60 mm (modèle 70.11 × 150.28) */
  const ZOOM = { fnac: [1.06, 1.06], p70: [74.66 / 70.11, 159.60 / 150.28], lsol: [1.07, 1.07] };
  const zoomOf = fam => ZOOM[fam] || [1, 1];
  function slotSize(fam) {
    const [zx, zy] = zoomOf(fam);
    const f = (fam === 'fnac' || fam === 'bf') ? SIZE[fam] : PH.formats.SIZE[fam === 'lsol' ? 'long' : fam];
    return { w: f.w * zx, h: f.h * zy };
  }

  /* ---------- Une page A4 sur un canvas (pxPerMm = résolution) ---------- */
  function drawPage(page, pxPerMm, cut) {
    const c = document.createElement('canvas');
    c.width = Math.round(A4.w * pxPerMm);
    c.height = Math.round(A4.h * pxPerMm);
    const ctx = c.getContext('2d');
    ctx.scale(pxPerMm, pxPerMm);
    drawPageOn(ctx, page, cut);
    return c;
  }

  /* Dessine une page dans un contexte en millimètres (canvas, ou contexte vectoriel pour le PDF) */
  function drawPageOn(ctx, page, cut) {
    const fam = (page && page.family) || 'fnac';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, A4.w, A4.h);
    if (fam === 'info') { PH.infoPage.draw(ctx, page); return; }
    const hooks = (page && page.hooks) || [];
    const L = LAYOUT[fam] || LAYOUT.fnac;
    const S = slotSize(fam);
    const rows = Math.ceil(L.per / L.cols);
    /* hooks et Black Friday : grille centrée ; grands formats : marges des PDF (10.19 mm en haut), 5 mm entre deux */
    const gap = fam === 'fnac' || fam === 'bf' ? 0 : 5;
    const totalW = L.cols * S.w + (L.cols - 1) * gap;
    const totalH = rows * S.h + (rows - 1) * gap;
    const origin = {
      x: (A4.w - totalW) / 2,
      y: fam === 'fnac' || fam === 'bf' ? (A4.h - totalH) / 2 : 10.19
    };
    if (fam === 'p18') origin.x = 10.19;
    if (fam === 'noel' || fam === 'sol' || fam === 's30' ) { origin.x = 0; origin.y = 0; }
    for (let i = 0; i < L.per; i++) {
      const x = origin.x + (i % L.cols) * (S.w + gap);
      const y = origin.y + Math.floor(i / L.cols) * (S.h + gap);
      const t = hooks[i];
      if (t) {
        const [zx, zy] = zoomOf(fam);
        ctx.save();
        ctx.translate(x, y);
        if (zx !== 1 || zy !== 1) ctx.scale(zx, zy);
        if (t.sol && PH.formats.drawSolLabel(ctx, t, fam === 'lsol' ? 'long' : fam)) { /* modèle Soldes dans le format habituel */ }
        else if (fam === 'bf') drawHook(ctx, t, 0, 0);
        else if (fam === 'fnac') drawFnac(ctx, t, 0, 0);
        else PH.formats.draw(ctx, t, 0, 0);
        ctx.restore();
      }
      if (cut && fam === 'bf') {
        ctx.strokeStyle = '#9a9a9a';
        ctx.lineWidth = 0.15;
        ctx.setLineDash([1, 0.8]);
        ctx.strokeRect(x, y, S.w, S.h);
        ctx.setLineDash([]);
      }
    }
  }

  function loadImg(src) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
  }

  let assetsLoaded = null;
  async function fontsReady() {
    if (!assetsLoaded) {
      assetsLoaded = Promise.all([PH.formats.ready(), ...Object.entries(IMG).map(async ([k, src]) => { images[k] = await loadImg(src); })]);
    }
    await assetsLoaded;
    if (!document.fonts) return;
    try {
      /* police Fnac importée (Réglages) */
      if (PH.fontpack) await PH.fontpack.ready();
      /* allSettled : une police absente (Gilroy non fournie) ne bloque pas les autres */
      await Promise.allSettled([
        document.fonts.load('400 20px "Archivo Black"'),
        document.fonts.load('800 20px Poppins'),
        document.fonts.load('600 20px Poppins'),
        document.fonts.load('400 20px Poppins'),
        document.fonts.load(`400 20px ${F_GIL}`),
        document.fonts.load(`600 20px ${F_GIL}`),
        document.fonts.load(`700 20px ${F_GIL}`),
        document.fonts.load('700 20px "PHSerifBold"'),
        document.fonts.load(`900 20px ${F_GIL}`)
      ]);
    } catch (e) { /* polices de secours */ }
    try { headWeight = document.fonts.check('20px "Archivo Black"') ? 400 : 900; } catch (e) { headWeight = 900; }
  }

  /* Indique quelle police est réellement utilisée pour les modèles Fnac */
  function fnacFont() {
    try {
      if (document.fonts.check('900 20px "PHGilroy"') && [...document.fonts].some(f => f.family.replace(/"/g, '') === 'PHGilroy' && f.status === 'loaded')) return 'Gilroy';
    } catch (e) { /* ignoré */ }
    return 'Outfit (remplace Gilroy)';
  }

  return { SLOT: SIZE, templateImages: () => Object.values(images).concat(PH.formats.images()), coverAdh, paginate, drawPage, drawPageOn, drawHook, drawFnac, fontsReady, expand, valid, esc, typeOf, fnacFont, familyOf, PER_PAGE, SIZE, LAYOUT };
})();
