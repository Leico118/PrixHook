/* PrixHook — grands formats copiés des PDF Fnac (positions relevées au 1/100 mm)
   - long : format allongé 190 × 62 mm (sèche-cheveux, enceintes, imprimantes)
   - p70  : 70 × 140 mm (petit électroménager, Dyson, aspirateurs, lisseurs, boucleurs)
   - p18  : 18 × 18 cm (téléphones)
   Chaque format existe en Standard (prix + adhérent −5 %) et Bon plan.
   Les coordonnées ci-dessous sont celles de la page A4 d'origine ; le cadre commence à 10.19 mm. */
window.PH = window.PH || {};

PH.formats = (function () {
  const P = PH.pricing;
  const PT = 25.4 / 72;
  const O = 10.19;
  const GIL = '"PHGilroy", "PHOutfit", "Outfit", "Poppins", Arial, sans-serif';
  const SERIF = '"PHSerifBold", "Times New Roman", "Liberation Serif", "Noto Serif", serif';

  /* Intitulés des cases de caractéristiques (texte des PDF) */
  const LONG_SLOTS = {
    r1:  { c: 165.55, lb: 16.14, vb: 20.11, ls: 7.5,  vs: 7.5, w: 56 },
    r2a: { c: 44.55,  lb: 30.96, vb: 34.66, ls: 7.5,  vs: 7.5, w: 56 },
    r2b: { c: 105.26, lb: 30.96, vb: 34.66, ls: 7.5,  vs: 7.5, w: 56 },
    r2c: { c: 165.65, lb: 30.69, vb: 34.66, ls: 7.5,  vs: 7.5, w: 56 },
    r3a: { c: 32.01,  lb: 45.24, vb: 48.42, ls: 5.25, vs: 6,   w: 32 },
    r3b: { c: 67.75,  lb: 44.98, vb: 48.15, ls: 5.25, vs: 6,   w: 32 },
    r3c: { c: 103.55, lb: 44.98, vb: 48.42, ls: 5.25, vs: 6,   w: 32 }
  };
  const LONG_KINDS = {
    cheveux: [['r1', 'FONCTIONNALITÉS APPAREILS DE COIFFURE'], ['r2a', 'NOMBRE DE POSITIONS DE TEMPÉRATURE'],
      ['r2b', 'NOMBRE DE VITESSE(S)'], ['r2c', 'NATURE DES CHEVEUX'], ['r3a', 'LONGUEUR DES CHEVEUX'], ['r3b', 'PUISSANCE']],
    enceinte: [['r1', 'COMMUNICATION SANS FIL'], ['r2a', 'ASSISTANT VOCAL INTÉGRÉ'],
      ['r2b', 'PUISSANCE DE SORTIE (EN WATTS)'], ['r2c', 'ENTRÉES AUDIO'], ['r3a', 'DIMENSIONS'], ['r3b', 'POIDS']],
    imprimante: [['r1', 'NOMBRE DE CARTOUCHES'], ['r2a', 'RÉSOLUTION OPTIQUE'], ['r2b', 'COMMUNICATION SANS FIL'],
      ['r2c', "TECHNOLOGIE D'IMPRESSION"], ['r3a', "VITESSE D'IMPRESSION COULEUR"], ['r3b', "VITESSE D'IMPRESSION NOIR"], ['r3c', 'POIDS']]
  };
  /* 70 × 140 : 8 cases (2 × 4), positions relevées sur le modèle ; intitulés selon le produit */
  const P70_ROWS = [24.84, 35.34, 45.83, 56.25];
  const P70_COLS = [29.96, 60.52];
  const P70_SLOTS = [];
  P70_ROWS.forEach(top => P70_COLS.forEach(c => P70_SLOTS.push({ c, lb: top + 3.21, vb: top + 8.32 })));
  /* Intitulés par type de produit (utilisés tant que l'IA n'a pas proposé mieux) */
  /* Types de produit pour le 70 × 140 : intitulés des 8 cases (choix « Type de produit » ou détection par le nom) */
  const P70_CATS = {
    cafe: { n: 'Machine à café', re: /CAFE|CAFÉ|EXPRESSO|ESPRESSO|DOLCE GUSTO|TASSIMO|SENSEO|KRUPS|DELONGHI|DE'LONGHI|JURA|MELITTA|SAGE|BARISTA|CAPSULE|NESPRESSO|INISSIA|ESSENZA|VERTUO/,
      l: ['Compatibilité', 'Capacité du réservoir', 'Finesse de la mouture réglable', 'Fonctionnalité machine expresso', 'Puissance', 'Classe énergétique', 'Dimensions', 'Poids'] },
    bouilloire: { n: 'Bouilloire', re: /BOUILLOIRE|KETTLE/, l: ['Capacité', 'Puissance', 'Nombre de programmes', 'Température réglable', 'Matériau', 'Arrêt automatique', 'Dimensions', 'Poids'] },
    cuisson: { n: 'Raclette / grill / appareil de cuisson', re: /RACLETTE|FONDUE|GRILL|PLANCHA|CREPI|GAUFRI|CROQUE|APPAREIL A|POIERLON|WOK/, l: ['Fonctionnalité appareil de cuisson', 'Interrupteur', 'Nombre de personnes', 'Revêtement', 'Puissance', 'Poids', 'Dimensions', 'Longueur du câble'] },
    aspirateur: { n: 'Aspirateur', re: /ASPI|VACUUM|DYSON V\d|DYSON GEN|ROBOT ASP|SHARK/, l: ["Type d'aspirateur", 'Autonomie', "Puissance d'aspiration", 'Capacité du réservoir', 'Filtration', 'Accessoires inclus', 'Poids', 'Niveau sonore'] },
    coiffure: { n: 'Lisseur / boucleur / brosse soufflante', re: /LISSEUR|BOUCLEUR|AIRWRAP|CURL|BROSSE|STYLER|STRAIGHT|COIFF|GHD/, l: ['Fonctionnalités appareils de coiffure', 'Nombre de positions de température', 'Température maximale', 'Nature des cheveux', 'Longueur des cheveux', 'Revêtement', 'Puissance', 'Poids'] },
    friteuse: { n: 'Friteuse / airfryer', re: /FRITEUSE|AIR ?FRYER|AIRFRYER|NINJA/, l: ['Capacité', 'Puissance', 'Nombre de programmes', 'Température maximale', 'Minuteur', 'Revêtement', 'Dimensions', 'Poids'] },
    plongeant: { n: 'Mixeur plongeant', re: /PLONGEANT|STICK|HAND ?BLENDER|PIED MIXEUR/, l: ['Puissance', 'Nombre de vitesses', 'Fonction turbo', 'Matériau du pied', 'Accessoires inclus', 'Longueur du câble', 'Dimensions', 'Poids'] },
    blender: { n: 'Blender / robot / batteur', re: /BLENDER|MIXEUR|ROBOT|EXTRACTEUR|CENTRIFUGEUSE|HACHOIR|BATTEUR|KITCHENAID/, l: ['Capacité du bol', 'Puissance', 'Nombre de vitesses', 'Programmes', 'Matériau du bol', 'Accessoires inclus', 'Dimensions', 'Poids'] },
    vapeur: { n: 'Défroisseur / fer / centrale vapeur', re: /DEFROISSEUR|DÉFROISSEUR|VAPEUR|FER A|STEAM/, l: ['Type de défroisseur', 'Puissance', 'Débit vapeur', 'Capacité du réservoir', 'Temps de chauffe', 'Semelle', 'Longueur du câble', 'Poids'] },
    toaster: { n: 'Grille-pain', re: /GRILLE.?PAIN|TOASTER/, l: ['Nombre de fentes', 'Puissance', 'Nombre de niveaux de brunissage', 'Fonction décongélation', 'Matériau', 'Tiroir ramasse-miettes', 'Dimensions', 'Poids'] },
    rasage: { n: 'Rasoir / tondeuse', re: /RASOIR|SHAVER|TONDEUSE|TRIMMER/, l: ['Type de rasage', 'Autonomie', 'Temps de charge', 'Utilisation sous l\'eau', 'Nombre de têtes', 'Accessoires inclus', 'Station de nettoyage', 'Poids'] },
    general: { n: 'Autre (général)', re: null, l: ['Fonctionnalités', 'Puissance', 'Capacité', 'Nombre de programmes', 'Matériau', 'Accessoires inclus', 'Dimensions', 'Poids'] }
  };
  const ORDER = ['plongeant', 'cafe', 'bouilloire', 'cuisson', 'aspirateur', 'coiffure', 'friteuse', 'blender', 'vapeur', 'toaster', 'rasage'];
  function p70Cat(t) {
    if (t.cat && P70_CATS[t.cat]) return t.cat;
    if (t.kind === 'cafe') return 'cafe';
    const n = String(t.name || '').toUpperCase();
    return ORDER.find(k => P70_CATS[k].re.test(n)) || 'general';
  }
  function p70Labels(t) {
    if (Array.isArray(t.labels) && t.labels.some(Boolean)) return t.labels;
    return P70_CATS[p70Cat(t)].l;
  }

  const P18_SLOTS = [
    { l: 'Processeur', c: 37.40, lb: 36.25, vb: 39.69 },
    { l: "Taille de l'écran", c: 84.00, lb: 36.25, vb: 39.69 },
    { l: 'Capacité de stockage', c: 37.56, lb: 45.24, vb: 48.42 },
    { l: 'Mémoire installée', c: 83.96, lb: 45.24, vb: 48.68 },
    { l: 'Résolution photo', c: 37.50, lb: 54.24, vb: 57.94 },
    { l: 'Capacité de la batterie', c: 84.20, lb: 53.97, vb: 57.68 },
    { l: 'Poids du produit', c: 37.40, lb: 63.24, vb: 66.94 },
    { l: 'Indice de réparabilité', c: 84.10, lb: 63.24, vb: 66.94 },
    { l: 'Indice DAS Tête en W/Kg', c: 37.50, lb: 72.50, vb: 76.20 }
  ];

  /* Prix : entier en Gilroy + centimes en Times Bold surélevés (comme les PDF) ; « 70.- » si rond.
     a = 'c' (centré sur x), 'r' (aligné à droite sur x), min/max = zone autorisée */
  const S = {
    long: {
      w: 190.23, h: 62.17, img: { std: 'img/long-std.png', bp: 'img/long-bp.png' }, adhPill: [144.7, 47.0, 161.2, 50.5], adhBg: 'rgb(49,50,49)',
      name: { x: 15.66, b: 17.73, s: 15, maxW: 118, lines: 2 },
      sku: { x: 34.0, b: 63.24, s: 7.5, a: 'c' },
      std: {
        main: { w: 900, s: 56.25, cs: 28.12, up: 6.88, a: 'r', x: 153.26, b: 69.32, min: 80, max: 153.26 },
        adh:  { w: 400, s: 18.75, cs: 9.37, up: 2.47, a: 'c', x: 163.36, b: 66.94, min: 155, max: 199 }
      },
      bp: {
        main: { w: 900, s: 41.25, cs: 20.62, up: 5.12, a: 'r', x: 162.35, b: 69.59, min: 97, max: 162.35 },
        old:  { w: 400, s: 15, cs: 7.5, up: 2.03, a: 'r', x: 161.26, b: 57.68, min: 120, max: 162 },
        disc: { w: 900, s: 15, cs: 7.5, up: 2.1, a: 'c', x: 178.1, b: 64.82, min: 167, max: 192 }
      }
    },
    p70: {
      w: 70.11, h: 150.28, img: { std: 'img/p70-std.jpg', bp: 'img/p70-bp.jpg' }, adhPill: [40.2, 70.0, 56.7, 73.8], adhBg: 'rgb(50,50,50)',
      name: { x: 15.56, b: 16.40, s: 9, maxW: 59.5, lines: 2 },
      sku: { x: 74.44, b: 70.64, s: 6, a: 'r' },
      ean: { x: 74.15, b: 72.76, s: 6, a: 'r' },
      repar: { x: 15.85, b: 73.29, s: 6 },
      std: {
        main: { w: 900, s: 30, cs: 15, up: 3.80, a: 'c', x: 30.71, b: 88.64, min: 12, max: 50 },
        adh:  { w: 400, s: 10.5, cs: 5.25, up: 1.49, a: 'c', x: 58.76, b: 87.84, min: 51, max: 79 }
      },
      bp: {
        main: { w: 900, s: 30, cs: 15, up: 3.79, a: 'c', x: 29.10, b: 92.87, min: 12, max: 50 },
        old:  { w: 400, s: 11.25, cs: 5.62, up: 1.59, a: 'r', x: 47.16, b: 84.14, min: 30, max: 50 },
        disc: { w: 400, s: 10.5, cs: 5.25, up: 1.49, a: 'c', x: 57.41, b: 88.90, min: 50, max: 66 }
      }
    },
    /* Soldes 30 × 30 (modèle officiel : carré de 210 mm en haut d'une page A4) */
    s30: { w: 210, h: 297, img: { std: 'img/sol-30.jpg', bp: 'img/sol-30.jpg' } },
    /* Soldes (modèle A3 réduit sur une page A4) */
    sol: { w: 210, h: 297, img: { std: 'img/soldes.jpg', bp: 'img/soldes.jpg' } },
    /* A4 Bon plan Noël : page entière, coordonnées de la page (pas de cadre décalé) */
    noel: {
      w: 210, h: 297, img: { std: 'img/noel-bp.jpg', bp: 'img/noel-bp.jpg' }
    },
    p18: {
      w: 180.18, h: 170.12, img: { std: 'img/p18-std.jpg', bp: 'img/p18-bp.jpg' }, adhPill: [66.6, 101.4, 84.6, 104.5],
      name: { x: 15.66, b: 17.73, s: 13.5, maxW: 95, lines: 2 },
      sku: { x: 72.86, b: 76.20, s: 6, a: 'c' },
      ean: { x: 95.16, b: 76.20, s: 6, a: 'c' },
      std: {
        main: { w: 900, s: 60, cs: 30, up: 7.31, a: 'c', x: 53.98, b: 123.82, min: 13, max: 77 },
        adh:  { w: 400, s: 10.5, cs: 5.25, up: 1.50, a: 'c', x: 85.80, b: 120.39, min: 78, max: 108 }
      },
      bp: {
        main: { w: 900, s: 60, cs: 30, up: 7.31, a: 'c', x: 58.14, b: 130.44, min: 13, max: 73 },
        old:  { w: 400, s: 12, cs: 6, up: 1.68, a: 'r', x: 72.86, b: 114.83, min: 50, max: 74 },
        disc: { w: 900, s: 12, cs: 6, up: 1.68, a: 'c', x: 86.32, b: 122.24, min: 76, max: 98 }
      }
    }
  };

  const images = {};
  function loadImg(src) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
  }
  let loading = null;
  function ready() {
    if (!loading) {
      const all = [];
      Object.values(S).forEach(f => Object.values(f.img).forEach(src => all.push(src)));
      ['img/sol-hook.jpg', 'img/sol-long.jpg', 'img/sol-p70.jpg'].forEach(src => all.push(src));
      loading = Promise.all(all.map(async src => { images[src] = await loadImg(src); }));
    }
    return loading;
  }

  const gil = (ctx, w, sizePt) => { ctx.font = `${w} ${sizePt * PT}px ${GIL}`; };
  const serif = (ctx, sizePt) => { ctx.font = `700 ${sizePt * PT}px ${SERIF}`; };

  /* Mesure d'un prix : entier (+ centimes) ou « 70.- » */
  function priceParts(v) {
    const s = P.split(v);
    return s.cents === '–' ? { int: s.int + '.-', cents: '' } : { int: s.int, cents: s.cents };
  }
  function measure(ctx, parts, d, k) {
    gil(ctx, d.w, d.s * k);
    const wi = PH.kt.width(ctx, parts.int);
    let wc = 0;
    if (parts.cents) { serif(ctx, d.cs * k); wc = PH.kt.width(ctx, parts.cents); }
    return { wi, wc, w: wi + wc };
  }
  /* Dessine le prix et renvoie sa boîte (pour le trait du prix barré) */
  function price(ctx, v, d) {
    const parts = priceParts(v);
    let k = 1;
    let m = measure(ctx, parts, d, k);
    const room = d.max - d.min;
    if (m.w > room) { k = room / m.w; m = measure(ctx, parts, d, k); }
    let x = d.a === 'r' ? d.x - m.w : d.a === 'c' ? d.x - m.w / 2 : d.x;
    if (x + m.w > d.max) x = d.max - m.w;
    if (x < d.min) x = d.min;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    gil(ctx, d.w, d.s * k);
    PH.kt.fill(ctx, parts.int, x - O, d.b - O);
    if (parts.cents) {
      serif(ctx, d.cs * k);
      PH.kt.fill(ctx, parts.cents, x + m.wi - O, d.b - d.up * k - O);
    }
    return { x, w: m.w, b: d.b, size: d.s * k * PT };
  }

  /* Trait du prix barré : du bas-gauche au haut-droit de la boîte du prix (comme les PDF) */
  function strike(ctx, box) {
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(0.15, box.size * 0.045);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(box.x - O, box.b + 0.25 * box.size - O);
    ctx.lineTo(box.x + box.w - O, box.b - 0.93 * box.size - O);
    ctx.stroke();
    ctx.restore();
  }

  /* Coupe le nom en lignes (Gilroy Heavy), réduit la police si besoin */
  function nameLines(ctx, text, d) {
    const words = String(text || '').toUpperCase().split(/\s+/).filter(Boolean);
    for (let s = d.s; s >= d.s * 0.55; s -= 0.25) {
      gil(ctx, 900, s);
      const lines = [];
      let cur = '', ok = true;
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (PH.kt.width(ctx, t) <= d.maxW) cur = t;
        else {
          if (!cur || PH.kt.width(ctx, w) > d.maxW) { ok = false; break; }
          lines.push(cur); cur = w;
        }
      }
      if (cur) lines.push(cur);
      if (ok && lines.length <= d.lines) return { s, lines };
    }
    gil(ctx, 900, d.s * 0.55);
    return { s: d.s * 0.55, lines: [words.join(' ')] };
  }

  function drawName(ctx, t, d) {
    const r = nameLines(ctx, t.name, d);
    gil(ctx, 900, r.s);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'left';
    const top = d.b - 0.7 * d.s * PT;              /* le haut des majuscules ne bouge pas */
    const b0 = top + 0.7 * r.s * PT;
    const lh = r.s * PT * 1.08;
    r.lines.forEach((ln, i) => PH.kt.fill(ctx, ln, d.x - O, b0 + i * lh - O));
  }

  function text(ctx, str, x, b, sizePt, w, align, color) {
    if (!str) return;
    gil(ctx, w, sizePt);
    ctx.fillStyle = color || '#000';
    ctx.textAlign = align === 'r' ? 'right' : align === 'c' ? 'center' : 'left';
    PH.kt.fill(ctx, String(str), x - O, b - O);
  }

  /* Intitulé de case : SemiBold, 2 lignes max, réduit si trop long */
  function label(ctx, str, c, lb, sizePt, maxW) {
    let size = sizePt, lines;
    for (; size >= sizePt * 0.7; size -= 0.25) {
      gil(ctx, 600, size);
      lines = [];
      let cur = '';
      String(str).split(/\s+/).forEach(w => {
        const t = cur ? cur + ' ' + w : w;
        if (PH.kt.width(ctx, t) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
      });
      if (cur) lines.push(cur);
      if (lines.length <= 2 && lines.every(l => PH.kt.width(ctx, l) <= maxW)) break;
    }
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    lines.slice(0, 2).forEach((ln, i) => PH.kt.fill(ctx, ln, c - O, lb + i * 2.64 * size / sizePt - O));
  }

  /* Valeur de caractéristique : 3 lignes max, centrée sur sa ligne de base */
  function value(ctx, str, c, vb, sizePt, maxW) {
    if (!str) return;
    gil(ctx, 400, sizePt);
    const words = String(str).split(/\s+/);
    const lines = [];
    let cur = '';
    words.forEach(w => {
      const t = cur ? cur + ' ' + w : w;
      if (PH.kt.width(ctx, t) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    const ls = lines.slice(0, 3);
    const lh = sizePt * PT * 1.0;
    const b0 = vb - (ls.length - 1) / 2 * lh;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ls.forEach((ln, i) => PH.kt.fill(ctx, ln, c - O, b0 + i * lh - O));
  }

  function isCafe(t) {
    return /\b(CAFE|CAFÉ|EXPRESSO|ESPRESSO|DOLCE GUSTO|TASSIMO|SENSEO|KRUPS|DELONGHI|DE'LONGHI|JURA|MELITTA|SAGE|BARISTA|CAPSULE)/i.test(t.name || '');
  }

  /* Dessine une affiche, coin haut-gauche du cadre en (x, y) */
  /* ======================================================================
     A4 Bon plan Noël (positions relevées sur 3hv_noel_bp.pdf)
     ====================================================================== */
  const NOEL = {
    name: { c: 105, b: 93.41, s: 37.07, maxW: 186 },
    sub:  { c: 105, b: 106.86, s: 29.13, maxW: 186 },
    old:  { w: 400, s: 39.72, cs: 19.86, up: 4.86, a: 'r', x: 113.93, b: 143.29, min: 40, max: 113.93 },
    main: { w: 900, s: 90.03, cs: 45.0, up: 11.0, a: 'r', x: 114.0, b: 171.31, min: 8, max: 114.0 },
    disc: { w: 900, s: 42.36, cs: 21.18, up: 5.17, a: 'c', x: 155.56, b: 161.04, min: 129, max: 182 },
    sku:  { x: 11.14, b: 279.29, s: 6.35 }
  };
  function centered(ctx, str, d, w) {
    let s = d.s;
    gil(ctx, w, s);
    let wd = PH.kt.width(ctx, str);
    if (wd > d.maxW) { s = s * d.maxW / wd; gil(ctx, w, s); wd = PH.kt.width(ctx, str); }
    ctx.textAlign = 'left';
    PH.kt.fill(ctx, str, d.c - wd / 2, d.b);
    return s;
  }
  function drawNoel(ctx, t, x, y) {
    const f = S.noel;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, f.w, f.h);
    ctx.clip();
    const img = images[f.img.bp];
    if (img) ctx.drawImage(img, 0.2, 0.2, 209.8, 296.5);
    else { ctx.fillStyle = '#9b1a1a'; ctx.fillRect(0, 0, f.w, f.h); }
    /* le décalage O des autres formats n'existe pas ici : on le compense */
    ctx.translate(O, O);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';

    /* Nom : Gilroy Heavy 37 pt, centré ; 2 lignes si trop long */
    const name = String(t.name || '').toUpperCase().trim();
    const words = name.split(/\s+/).filter(Boolean);
    gil(ctx, 900, NOEL.name.s);
    let lines = [name];
    if (PH.kt.width(ctx, name) > NOEL.name.maxW && words.length > 1) {
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
        const m = Math.max(PH.kt.width(ctx, a), PH.kt.width(ctx, b));
        if (!best || m < best.m) best = { m, l: [a, b] };
      }
      lines = best.l;
    }
    let nb = NOEL.name.b;
    if (lines.length === 2) nb -= 7;
    let ns = NOEL.name.s;
    lines.forEach((ln, i) => {
      gil(ctx, 900, ns);
      const w = PH.kt.width(ctx, ln);
      if (w > NOEL.name.maxW) ns = Math.min(ns, NOEL.name.s * NOEL.name.maxW / w);
    });
    lines.forEach((ln, i) => centered(ctx, ln, { ...NOEL.name, s: ns, c: NOEL.name.c - O, b: nb + i * ns * PT * 1.05 - O }, 900));
    const lastB = nb + (lines.length - 1) * ns * PT * 1.05;

    /* Infos (couleurs, etc.) : Gilroy Regular 29 pt, sous le nom */
    if (t.sub) centered(ctx, String(t.sub).toUpperCase(), { ...NOEL.sub, c: NOEL.sub.c - O, b: lastB + (NOEL.sub.b - NOEL.name.b) - O }, 400);

    /* SKU : Gilroy Regular 6.35 pt, en bas à gauche */
    if (t.sku) { gil(ctx, 400, NOEL.sku.s); ctx.textAlign = 'left'; PH.kt.fill(ctx, String(t.sku), NOEL.sku.x - O, NOEL.sku.b - O); }

    const newP = P.parse(t.newPrice), oldP = P.parse(t.oldPrice);
    price(ctx, newP, NOEL.main);
    if (oldP > newP) {
      const ob = price(ctx, oldP, NOEL.old);
      /* trait blanc du bas-gauche au haut-droit, comme sur le PDF */
      ctx.save();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.55;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ob.x - 0.1 - O, ob.b - 0.07 * ob.size - O);
      ctx.lineTo(ob.x + ob.w - O, ob.b - 0.62 * ob.size - O);
      ctx.stroke();
      ctx.restore();
      price(ctx, Math.round((oldP - newP) * 100) / 100, NOEL.disc);
    }
    ctx.restore();
  }

  /* ======================================================================
     Soldes Fnac (positions relevées sur SOLDES-HIVER_FLYER-MANOR_A3.pdf, en mm A3,
     puis réduites à la page A4 : même proportions, A3 exact si imprimé « Ajuster » sur A3)
     ====================================================================== */
  const SOL_TACHE = [["M", 0.0, -0.0], ["C", -2.984, 3.359, -2.514, 8.462, -1.466, 11.145], ["C", -9.333, 16.495, -5.682, 26.113, -0.921, 27.364], ["C", 0.03, 29.428, -2.094, 34.261, 3.77, 34.673], ["C", 10.892, 34.88, 91.954, 30.546, 103.684, 32.816], ["C", 107.637, 32.915, 107.245, 32.403, 107.873, 31.165], ["C", 108.502, 29.307, 111.224, 21.464, 106.617, 19.607], ["C", 100.961, 18.162, 95.096, 17.34, 95.096, 17.34], ["C", 97.61, 15.892, 99.076, 14.86, 99.495, 13.002], ["C", 99.914, 10.939, 99.495, 6.604, 98.657, 5.779], ["C", 97.242, 3.906, 94.677, 4.334, 93.839, 3.921], ["C", 96.687, 2.499, 96.772, -2.064, 94.887, -3.509], ["C", 92.373, -4.747, 71.427, -7.43, 54.46, -6.604], ["C", 37.075, -6.604, 10.11, -6.76, 0.0, -0.0]];
  const SOL_TAG = [["M", 0.0, -0.0], ["C", 0.0, -0.0, -109.426, 2.297, -114.293, 5.081], ["L", -122.079, 5.768], ["C", -122.079, 5.768, -124.529, 6.701, -125.23, 4.17], ["C", -125.93, 1.64, -127.866, -5.041, -127.866, -5.041], ["L", -129.928, -13.7], ["C", -129.928, -13.7, -130.241, -16.519, -129.157, -17.185], ["C", -128.072, -17.851, -122.62, -18.877, -122.62, -18.877], ["C", -122.62, -18.877, -107.269, -21.3, -101.158, -21.542], ["C", -95.048, -21.783, -82.822, -22.215, -80.716, -22.216], ["C", -78.611, -22.217, -50.172, -22.564, -50.172, -22.564], ["C", -50.172, -22.564, -19.787, -22.255, -15.785, -22.24], ["C", -11.784, -22.226, -6.938, -22.218, -6.938, -22.218], ["C", -6.938, -22.218, -4.887, -22.477, -3.669, -20.421], ["C", -2.451, -18.365, -0.288, -13.927, -0.288, -13.927], ["C", -0.288, -13.927, 1.542, -8.588, 1.874, -6.751], ["C", 2.206, -4.915, 2.57, -1.968, 2.527, -1.445], ["C", 2.483, -0.921, 2.166, -0.047, 0.0, -0.0]];

  const SOL_K = 210 / 297;
  const SOL_YEL = 'rgb(228,160,21)', SOL_TAGC = 'rgb(241,174,30)';
  /* texte avec interlettrage (em) : renvoie la largeur en mm */
  function solW(ctx, w, pt, str, tr) {
    gil(ctx, w, pt);
    let x = 0;
    for (const ch of String(str)) x += ctx.measureText(ch).width + tr * pt * PT;
    return x - (String(str).length ? tr * pt * PT : 0);
  }
  function solT(ctx, w, pt, str, x, y, tr, align) {
    const wd = solW(ctx, w, pt, str, tr);
    let cx = align === 'c' ? x - wd / 2 : align === 'r' ? x - wd : x;
    ctx.textAlign = 'left';
    for (const ch of String(str)) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + tr * pt * PT; }
    return wd;
  }
  function solPath(ctx, segs) {
    ctx.beginPath();
    segs.forEach(s => { if (s[0] === 'M') ctx.moveTo(s[1], s[2]); else if (s[0] === 'L') ctx.lineTo(s[1], s[2]); else ctx.bezierCurveTo(s[1], s[2], s[3], s[4], s[5], s[6]); });
    ctx.closePath();
    ctx.fill();
  }
  /* prix « 1099.- » ou « 109⁹⁵ » : { w, pt, cpt, up, tr } ; renvoie la largeur */
  function solParts(v) {
    const r = Math.round(v * 100);
    return { round: r % 100 === 0, int: String(Math.floor(r / 100)), dec: String(r % 100).padStart(2, '0') };
  }
  function solPriceW(ctx, v, d) {
    const p = solParts(v);
    if (p.round) return solW(ctx, d.w, d.pt, p.int + '.-', d.tr);
    return solW(ctx, d.w, d.pt, p.int, d.tr) + d.tr * d.pt * PT + solW(ctx, d.w, d.cpt, p.dec, d.tr);
  }
  function solPrice(ctx, v, x0, base, d) {
    const p = solParts(v);
    if (p.round) return solT(ctx, d.w, d.pt, p.int + '.-', x0, base, d.tr);
    const a = solT(ctx, d.w, d.pt, p.int, x0, base, d.tr) + d.tr * d.pt * PT;
    return a + solT(ctx, d.w, d.cpt, p.dec, x0 + a, base - d.up, d.tr);
  }
  /* coupe un texte en lignes de largeur max */
  function solWrap(ctx, w, pt, str, tr, maxW) {
    const words = String(str || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    words.forEach(wd => {
      const t = cur ? cur + ' ' + wd : wd;
      if (cur && solW(ctx, w, pt, t, tr) > maxW) { lines.push(cur); cur = wd; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  const solQuotes = s => String(s || '').replace(/''|"/g, '\u2019\u2019').replace(/'/g, '\u2019');
  const SOL = {
    name: { w: 800, pt: 50, tr: -0.026, lh: 19.41, maxW: 255 },
    sub:  { w: 400, pt: 30, tr: -0.03, lh: 15.17, maxW: 210 },
    gap: 14.84, lastBase: 191.03, minFirst: 133.58, mainBase: 273.79,
    main: { w: 700, pt: 131.31, cpt: 76.56, up: 17.98, tr: -0.025 },
    old:  { w: 400, pt: 81.57, cpt: 47.55, up: 9.23, tr: -0.055 },
    disc: { w: 800, pt: 83.6, cpt: 48.7, up: 9.46, tr: -0.011 }
  };
  function drawSoldes(ctx, t, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath(); ctx.rect(0, 0, 210, 297); ctx.clip();
    const img = images[S.sol.img.bp];
    if (img) ctx.drawImage(img, 0, 0, 210, 297);
    else { ctx.fillStyle = 'rgb(198,24,31)'; ctx.fillRect(0, 0, 210, 297); }
    ctx.scale(SOL_K, SOL_K);           /* à partir d'ici : mm du modèle A3 */
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    if (t.kind === 'cat') drawSoldesCat(ctx, t); else drawSoldesProd(ctx, t);
    ctx.restore();
  }
  function drawSoldesProd(ctx, t) {
    const N = SOL.name, U = SOL.sub;
    const name = solQuotes(t.name);
    let nl = solWrap(ctx, N.w, N.pt, name, N.tr, N.maxW);
    let npt = N.pt;
    if (nl.length > 3) { npt = N.pt * 0.82; nl = solWrap(ctx, N.w, npt, name, N.tr, N.maxW); }
    const sl = t.sub ? solWrap(ctx, U.w, U.pt, solQuotes(t.sub), U.tr, U.maxW).slice(0, 3) : [];
    /* bloc ancré sur la dernière ligne ; descend si trop haut (comme sur le modèle) */
    let last = SOL.lastBase;
    const first = last - (sl.length ? (sl.length - 1) * U.lh + SOL.gap : 0) - (nl.length - 1) * N.lh * npt / N.pt;
    const shift = Math.max(0, SOL.minFirst - first);
    let yb = first + shift;
    nl.forEach(l => { const wd = solW(ctx, N.w, npt, l, N.tr); const s = wd > N.maxW ? N.maxW / wd : 1; solT(ctx, N.w, npt * s, l, 148.5, yb, N.tr, 'c'); yb += N.lh * npt / N.pt; });
    if (sl.length) { yb += SOL.gap - N.lh * npt / N.pt; sl.forEach(l => { solT(ctx, U.w, U.pt, l, 148.5, yb, U.tr, 'c'); yb += U.lh; }); }
    const mb = SOL.mainBase + shift;
    const newP = P.parse(t.newPrice), oldP = P.parse(t.oldPrice);
    const hasOld = oldP > newP && newP > 0;
    /* groupe prix + tache centré */
    const mw = solPriceW(ctx, newP, SOL.main);
    const group = hasOld ? mw + 12.1 + 109.3 : mw;
    const mx = 147.2 - group / 2;
    solPrice(ctx, newP, mx, mb, SOL.main);
    if (hasOld) {
      const ow = solPriceW(ctx, oldP, SOL.old);
      const ox1 = mx + mw - 2.9, ox0 = ox1 - ow, ob = mb - 38.16;
      solPrice(ctx, oldP, ox0, ob, SOL.old);
      ctx.save();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.93; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(ox0 - 7.6, ob - 0.21); ctx.lineTo(ox1 + 1.8, ob - 22.34); ctx.stroke();
      ctx.restore();
      const tx0 = mx + mw + 12.1;
      ctx.save();
      ctx.fillStyle = SOL_YEL;
      ctx.translate(tx0 + 1.46, mb - 50.33);
      solPath(ctx, SOL_TACHE);
      ctx.restore();
      const disc = Math.round((oldP - newP) * 100) / 100;
      let dw = solPriceW(ctx, disc, SOL.disc);
      const ds = dw > 96 ? 96 / dw : 1;
      const D = ds < 1 ? { ...SOL.disc, pt: SOL.disc.pt * ds, cpt: SOL.disc.cpt * ds, up: SOL.disc.up * ds } : SOL.disc;
      dw = solPriceW(ctx, disc, D);
      solPrice(ctx, disc, tx0 + 54.65 - 1.6 - dw / 2, mb - 24.84, D);
      solT(ctx, 400, 22.12, 'DE REMISE IMMÉDIATE', tx0 + 26.3, mb - 8.40, 0.005);
    }
    if (t.sku) solT(ctx, 400, 11, 'SKU : ' + t.sku, 73.0, 383.49, 0);
  }
  function drawSoldesCat(ctx, t) {
    const pct = String(Math.round(P.parse(t.upto) || 0));
    const nW = solW(ctx, 800, 344.45, '-' + pct, -0.025);
    const pW = solW(ctx, 800, 200.81, '%', 0);
    /* JUSQU'À commence 3.45 mm avant le « - » ; % chevauche de 6.08 mm */
    const gx0 = -3.45, gx1 = nW - 6.08 + pW;
    const nx = 146.8 - (gx1 + gx0) / 2;
    solT(ctx, 800, 37.9, 'JUSQU\u2019À', nx - 3.45, 168.60, -0.068);
    solT(ctx, 800, 344.45, '-' + pct, nx, 220.27, -0.025);
    solT(ctx, 800, 200.81, '%', nx + nW - 6.08, 179.81, 0);
    solT(ctx, 400, 53.85, 'SUR UNE SÉLECTION', 148.5, 255.30, -0.004, 'c');
    const cat = solQuotes(t.name).toUpperCase();
    let cw = solW(ctx, 800, 53.85, cat, -0.003);
    const cs = cw > 250 ? 250 / cw : 1;
    cw *= cs;
    const cx0 = 148.5 - cw / 2;
    const sx = (cw + 24.6) / 132.4;
    ctx.save();
    ctx.fillStyle = SOL_TAGC;
    ctx.translate(cx0 - 11.3 + 129.92 * sx, 281.64);
    ctx.scale(sx, 1);
    solPath(ctx, SOL_TAG);
    ctx.restore();
    ctx.fillStyle = '#fff';
    solT(ctx, 800, 53.85 * cs, cat, 148.5, 278.48, -0.003, 'c');
  }

  /* ======================================================================
     Soldes dans les formats habituels (modèles officiels hook / magnet / 70×150, police Poppins).
     Coordonnées en mm du modèle ; le dessin est étiré pour remplir la case du format de l'appli.
     ====================================================================== */
  const SOLV = 'Validité du 26.12.2026 au 31.01.2027';
  const SOLL = {
    fnac: { w: 89.96, h: 39.95, img: 'img/sol-hook.jpg',
      name: { w: 700, pt: 12.54, x: 2.81, b: 6.58, lh: 4.5, maxW: 85, lines: 2 },
      val: { pt: 6.51, x: 2.81, b: 19.82 }, sku: { pt: 5.30, x: 87.36, b: 18.23 }, ean: { pt: 5.30, x: 87.36, b: 20.35 },
      main: { w: 700, pt: 25.09, cpt: 14.55, up: 2.64, a: 'r', x: 65.49, b: 35.69, maxW: 24 },
      old: { w: 300, pt: 12.06, cpt: 6.99, up: 1.32, a: 'r', x: 65.49, b: 28.55, maxW: 14 },
      strike: [-0.3, -0.8, 0.3, -2.3, 0.28],
      soit: { pt: 3.37, x: 68.89, b: 27.75 },
      disc: { w: 700, pt: 11.82, cpt: 6.86, up: 1.3, a: 'c', x: 76.89, b: 31.46, maxW: 13 },
      di: { w: 400, pt: 4.70, x: 78.48, b: 34.90, txt: 'REMISE IMMÉDIATE' } },
    long: { w: 200.0, h: 65.88, img: 'img/sol-long.jpg',
      name: { w: 700, pt: 17.0, x: 8.0, b: 36.52, lh: 6.35, maxW: 92, lines: 3, vc: true },
      val: { pt: 7.36, x: 17.99, b: 62.45 }, sku: { pt: 7.36, x: 17.99, b: 59.01, left: true },
      main: { w: 700, pt: 56.68, cpt: 32.88, up: 5.82, a: 'r', x: 152.0, b: 35.99, maxW: 50 },
      old: { w: 300, pt: 26.93, cpt: 15.61, up: 2.92, a: 'r', x: 152.0, b: 19.06, maxW: 27 },
      strike: [-0.8, -2.3, 0.4, -5.4, 0.5],
      disc: { w: 700, pt: 29.76, cpt: 17.26, up: 2.9, a: 'c', x: 173.89, b: 30.43, maxW: 26 },
      di: { w: 300, pt: 8.78, x: 174.49, b: 39.69, txt: 'DE REMISE IMMÉDIATE' } },
    p70: { w: 70.1, h: 155.0, img: 'img/sol-p70.jpg',
      name: { w: 700, pt: 14.74, x: 35.05, b: 55.7, lh: 5.45, maxW: 63, lines: 4, vc: true, c: true },
      val2: { pt: 6.23, x: 22.49, b: [147.37, 150.55] }, sku: { pt: 6.23, x: 22.49, b: 144.46, left: true },
      main: { w: 700, pt: 48.19, cpt: 27.94, up: 5.02, a: 'c', x: 35.05, b: 94.72, maxW: 60 },
      old: { w: 300, pt: 25.51, cpt: 14.79, up: 2.65, a: 'c', x: 35.05, b: 80.44, maxW: 40 },
      strike: [-0.9, -2.2, 0.2, -5.0, 0.5],
      disc: { w: 700, pt: 31.18, cpt: 18.08, up: 3.0, a: 'c', x: 35.05, b: 112.71, maxW: 40 },
      di: { w: 300, pt: 9.35, x: 35.0, b: 122.24, txt: 'DE REMISE IMMÉDIATE' } }
  };
  function pop(ctx, w, pt) { ctx.font = `${w} ${pt * PT}px PHPoppins, PHGilroy, PHOutfit, sans-serif`; }
  function popW(ctx, w, pt, str) { pop(ctx, w, pt); return ctx.measureText(String(str)).width; }
  function popT(ctx, w, pt, str, x, b, align) {
    const wd = popW(ctx, w, pt, str);
    ctx.textAlign = 'left';
    ctx.fillText(String(str), align === 'c' ? x - wd / 2 : align === 'r' ? x - wd : x, b);
    return wd;
  }
  /* prix « 69⁹⁵ » / « 729.– » ; réduit si plus large que maxW ; renvoie { x0, x1 } */
  function popPrice(ctx, v, d) {
    const r = Math.round(v * 100), round = r % 100 === 0;
    const int = String(Math.floor(r / 100)), dec = String(r % 100).padStart(2, '0');
    const wOf = k => round ? popW(ctx, d.w, d.pt * k, int + '.–') : popW(ctx, d.w, d.pt * k, int) + popW(ctx, d.w, d.cpt * k, dec);
    let k = 1, wd = wOf(1);
    if (d.maxW && wd > d.maxW) { k = d.maxW / wd; wd = wOf(k); }
    const x0 = d.a === 'c' ? d.x - wd / 2 : d.a === 'r' ? d.x - wd : d.x;
    if (round) popT(ctx, d.w, d.pt * k, int + '.–', x0, d.b);
    else { const wi = popT(ctx, d.w, d.pt * k, int, x0, d.b); popT(ctx, d.w, d.cpt * k, dec, x0 + wi, d.b - d.up * k); }
    return { x0, x1: x0 + wd };
  }
  function popWrap(ctx, w, pt, str, maxW) {
    const words = String(str || '').trim().split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    words.forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if (cur && popW(ctx, w, pt, t) > maxW) { lines.push(cur); cur = wd; } else cur = t; });
    if (cur) lines.push(cur);
    return lines;
  }
  function drawSolLabel(ctx, t, fam) {
    const L = SOLL[fam];
    if (!L) return false;
    const slot = fam === 'fnac' ? PH.render.SLOT.fnac : S[fam];
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, slot.w, slot.h); ctx.clip();
    ctx.scale(slot.w / L.w, slot.h / L.h);
    const img = images[L.img];
    if (img) ctx.drawImage(img, 0, 0, L.w, L.h);
    else { ctx.fillStyle = 'rgb(194,16,16)'; ctx.fillRect(0, 0, L.w, L.h); }
    ctx.textBaseline = 'alphabetic';
    const dark = fam === 'fnac';
    /* nom */
    const N = L.name;
    let npt = N.pt, lines = popWrap(ctx, N.w, npt, String(t.name || '').toUpperCase(), N.maxW);
    while (lines.length > N.lines && npt > N.pt * 0.6) { npt *= 0.92; lines = popWrap(ctx, N.w, npt, String(t.name || '').toUpperCase(), N.maxW); }
    const lh = N.lh * npt / N.pt;
    let b0 = N.vc ? N.b - (lines.length - 1) * lh / 2 : N.b;
    ctx.fillStyle = dark ? '#000' : '#fff';
    lines.forEach((l, i) => {
      let pt = npt; const wd = popW(ctx, N.w, pt, l);
      if (wd > N.maxW) pt *= N.maxW / wd;
      popT(ctx, N.w, pt, l, N.x, b0 + i * lh, N.c ? 'c' : 'l');
    });
    /* validité, SKU, EAN */
    ctx.fillStyle = dark ? '#000' : '#fff';
    const val = t.validity || SOLV;
    if (L.val) popT(ctx, 400, L.val.pt, val, L.val.x, L.val.b);
    if (L.val2) { const m = val.match(/^(.*?)\s+(au .*)$/); const v2 = m ? [m[1], m[2]] : [val, '']; v2.forEach((s, i) => s && popT(ctx, 400, L.val2.pt, s, L.val2.x, L.val2.b[i])); }
    if (t.sku) popT(ctx, 400, L.sku.pt, t.sku, L.sku.x, L.sku.b, L.sku.left ? 'l' : 'r');
    if (L.ean && t.ean) popT(ctx, 400, L.ean.pt, t.ean, L.ean.x, L.ean.b, 'r');
    /* prix */
    ctx.fillStyle = '#fff';
    const newP = P.parse(t.newPrice), oldP = P.parse(t.oldPrice);
    popPrice(ctx, newP, L.main);
    if (oldP > newP) {
      const o = popPrice(ctx, oldP, L.old), s = L.strike;
      ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = s[4]; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(o.x0 + s[0], L.old.b + s[1]); ctx.lineTo(o.x1 + s[2], L.old.b + s[3]); ctx.stroke(); ctx.restore();
      if (L.soit) popT(ctx, 300, L.soit.pt, 'SOIT', L.soit.x, L.soit.b);
      popPrice(ctx, Math.round((oldP - newP) * 100) / 100, L.disc);
      popT(ctx, L.di.w, L.di.pt, L.di.txt, L.di.x, L.di.b, 'c');
    }
    ctx.restore();
    return true;
  }

  /* ---------- Soldes 30 × 30 (positions relevées sur 30x30_soldes.pdf) ---------- */
  function drawS30(ctx, t, x, y) {
    ctx.save();
    ctx.translate(x, y);
    const img = images[S.s30.img.bp];
    if (img) ctx.drawImage(img, 0.18, 0.18, 209.77, 209.77);
    else { ctx.fillStyle = 'rgb(198,24,31)'; ctx.fillRect(0, 0, 210, 210); }
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    /* nom : Gilroy Heavy 31.5 pt centré, 2 lignes si besoin */
    const name = solQuotes(t.name).toUpperCase();
    let lines = solWrap(ctx, 900, 31.46, name, -0.008, 185);
    let pt = 31.46;
    if (lines.length > 2) { pt = 26; lines = solWrap(ctx, 900, pt, name, -0.008, 185).slice(0, 3); }
    const lh = pt * PT * 1.05;
    let b = 67.51 - (lines.length - 1) * lh / 2;
    lines.forEach(l => { const w = solW(ctx, 900, pt, l, -0.008); const k = w > 190 ? 190 / w : 1; solT(ctx, 900, pt * k, l, 105, b, -0.008, 'c'); b += lh; });
    const newP = P.parse(t.newPrice), oldP = P.parse(t.oldPrice);
    const M = { w: 900, pt: 94.37, cpt: 47.2, up: 11.5, tr: -0.046 };
    let mw = solPriceW(ctx, newP, M);
    if (mw > 95) { const k = 95 / mw; M.pt *= k; M.cpt *= k; M.up *= k; mw = solPriceW(ctx, newP, M); }
    solPrice(ctx, newP, 102.17 - mw, 143.52, M);
    if (oldP > newP) {
      const O = { w: 400, pt: 26.21, cpt: 13.1, up: 3.2, tr: -0.046 };
      const ow = solPriceW(ctx, oldP, O), ox0 = 102.1 - ow;
      solPrice(ctx, oldP, ox0, 112.27, O);
      ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.34;
      ctx.beginPath(); ctx.moveTo(ox0 + 0.1, 112.27 - 3.2); ctx.lineTo(102.0, 112.27 - 5.6); ctx.stroke(); ctx.restore();
      const D = { w: 900, pt: 52.43, cpt: 26.2, up: 6.4, tr: -0.011 };
      const disc = Math.round((oldP - newP) * 100) / 100;
      let dw = solPriceW(ctx, disc, D);
      if (dw > 52) { const k = 52 / dw; D.pt *= k; D.cpt *= k; D.up *= k; dw = solPriceW(ctx, disc, D); }
      solPrice(ctx, disc, 144.78 - dw / 2, 136.31, D);
    }
    /* SKU et dates du « Valable du … au … » */
    if (t.sku) solT(ctx, 400, 5.24, String(t.sku), 13.56, 197.16, 0);
    const d = String(t.validity || '').match(/\d{1,2}\.\d{1,2}\.\d{2,4}/g) || ['26.12.2026', '31.01.2027'];
    solT(ctx, 400, 5.24, d[0], 72.3, 197.1, 0);
    if (d[1]) solT(ctx, 400, 5.24, d[1], 92.6, 197.1, 0);
    ctx.restore();
  }

  function draw(ctx, t, x, y) {
    if (t.fmt === 's30') return drawS30(ctx, t, x, y);
    if (t.fmt === 'sol') return drawSoldes(ctx, t, x, y);
    if (t.fmt === 'noel') return drawNoel(ctx, t, x, y);
    const f = S[t.fmt];
    if (!f) return;
    const bp = t.type === 'bp' && P.parse(t.oldPrice) > P.parse(t.newPrice);
    const kind = bp ? 'bp' : 'std';
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, f.w, f.h);
    ctx.clip();
    const img = images[f.img[kind]];
    if (img) ctx.drawImage(img, 0, 0, f.w, f.h);
    else { ctx.fillStyle = '#f2f1f1'; ctx.fillRect(0, 0, f.w, f.h); }

    drawName(ctx, t, f.name);
    const specs = Array.isArray(t.specs) ? t.specs : [];

    if (t.fmt === 'long') {
      text(ctx, t.sku, f.sku.x, f.sku.b, f.sku.s, 400, 'c');
      const k = LONG_KINDS[t.kind] || LONG_KINDS.cheveux;
      k.forEach(([slot, label], i) => {
        const s = LONG_SLOTS[slot];
        text(ctx, label, s.c, s.lb, s.ls, 600, 'c');
        value(ctx, specs[i], s.c, s.vb, s.vs, s.w);
      });
    } else if (t.fmt === 'p70') {
      text(ctx, t.sku, f.sku.x, f.sku.b, f.sku.s, 400, 'r');
      text(ctx, t.ean, f.ean.x, f.ean.b, f.ean.s, 400, 'r');
      text(ctx, 'Indice de réparabilité:', f.repar.x, f.repar.b, f.repar.s, 600, 'l');
      p70Labels(t).forEach((l, i) => {
        const s = P70_SLOTS[i];
        if (!s || !l) return;
        label(ctx, l, s.c, s.lb, 6, 27.5);
        value(ctx, specs[i], s.c, s.vb, 6, 27.5);
      });
    } else if (t.fmt === 'p18') {
      P18_SLOTS.forEach((s, i) => {
        text(ctx, s.l, s.c, s.lb, 6, 600, 'c');
        value(ctx, specs[i], s.c, s.vb, 6, 40);
      });
      text(ctx, 'SKU', f.sku.x, 72.23, 6, 400, 'c', '#fff');
      text(ctx, 'EAN', f.ean.x, 72.23, 6, 400, 'c', '#fff');
      text(ctx, t.sku, f.sku.x, f.sku.b, f.sku.s, 400, 'c');
      text(ctx, t.ean, f.ean.x, f.ean.b, f.ean.s, 400, 'c');
    }

    ctx.fillStyle = '#fff';
    const newP = P.parse(t.newPrice);
    if (bp) {
      const oldP = P.parse(t.oldPrice);
      price(ctx, newP, f.bp.main);
      strike(ctx, price(ctx, oldP, f.bp.old));
      price(ctx, Math.round((oldP - newP) * 100) / 100, f.bp.disc);
    } else {
      price(ctx, newP, f.std.main);
      if (t.noAdh) PH.render.coverAdh(ctx, images[f.img.std], f, f.adhPill, f.adhBg);
      else price(ctx, P.member(newP), f.std.adh);
    }
    ctx.restore();
  }

  /* Intitulés des cases (pour le formulaire) */
  function slotLabels(fmt, kind, name) {
    if (fmt === 'long') return (LONG_KINDS[kind] || LONG_KINDS.cheveux).map(x => x[1]);
    if (fmt === 'p18') return P18_SLOTS.map(s => s.l);
    if (fmt === 'p70') return p70Labels({ name, kind, labels: arguments[3], cat: arguments[4] });
    return [];
  }

  return { P70_CATS, p70Cat, draw, drawSolLabel, ready, SIZE: S, slotLabels, isCafe, p70Labels, images: () => Object.values(images) };
})();
