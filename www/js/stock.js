/* PrixHook — fichier « stock par famille » de ToolInABox (copié dans le Bloc-notes, fichier .txt)
   1er import = point 0 : toutes les affiches (prix de base + bons plans).
   Ensuite : comparaison avec le fichier précédent, seulement les changements. */
window.PH = window.PH || {};

PH.stock = (function () {
  const P = PH.pricing;
  const KEY = 'prixhook.stock.v1';      /* fichiers de référence */
  const KEY_KNOWN = 'prixhook.known.v1'; /* dernier prix connu de chaque SKU (articles absents d'un export, ex. stock 0) */
  const KEY_FMT = 'prixhook.formats.v1'; /* formats choisis à la main (par SKU) */

  /* ---------- Dates ---------- */
  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const today = () => ymd(new Date());
  function parseDate(s) {
    const m = String(s || '').match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (!m) return '';
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  }
  const showDate = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';

  /* ---------- Lecture du fichier ---------- */
  /* Fichier .txt du Bloc-notes (UTF-8, UTF-16 « Unicode » ou ANSI) */
  async function fileText(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2));
    if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf.subarray(2));
    if ((buf[0] === 0x50 && buf[1] === 0x4b) || (buf[0] === 0x25 && buf[1] === 0x50)) throw new Error('seuls les fichiers .txt du Bloc-notes sont acceptés');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { return new TextDecoder('windows-1252').decode(buf); }
  }

  /* ---------- Analyse des lignes ---------- */
  const COLS = ['SKU', 'EAN', 'SKU DESC', 'FAM', 'SSF', 'SEG', 'STOCK', 'PRIX', 'PRIXPROMO', 'PROMTYPE', 'FIN PROMO'];
  const unq = s => String(s == null ? '' : s).trim().replace(/^"(.*)"$/s, '$1').trim();
  const norm = s => unq(s).toUpperCase().replace(/\s+/g, ' ');

  function cleanName(s) {
    return unq(s).replace(/^\$\s*/, '').replace(/\*+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseText(txt) {
    const lines = String(txt).replace(/\r/g, '').split('\n');
    let idx = null;
    const raw = [];
    let skipped = 0;
    lines.forEach(line => {
      if (!line.trim()) return;
      let cells = line.split('\t');
      if (cells.length < 6) cells = line.split(/\s{2,}|;/);
      const up = cells.map(norm);
      if (up.includes('SKU') && (up.includes('PRIX') || up.includes('SKU DESC'))) {
        idx = {};
        COLS.forEach(c => { const i = up.indexOf(c); if (i >= 0) idx[c] = i; });
        return;
      }
      const I = idx || Object.fromEntries(COLS.map((c, i) => [c, i]));
      const get = c => (I[c] === undefined ? '' : unq(cells[I[c]]));
      const sku = get('SKU').replace(/\D/g, '');
      if (sku.length < 5) { skipped++; return; }
      const base = P.parse(get('PRIX'));
      const promo = P.parse(get('PRIXPROMO'));
      raw.push({
        sku,
        ean: get('EAN').replace(/\D/g, ''),
        name: cleanName(get('SKU DESC')),
        fam: get('FAM'),
        ssf: get('SSF'),
        stock: parseInt(get('STOCK'), 10),
        base: isFinite(base) ? base : NaN,
        promo: isFinite(promo) && promo > 0 ? promo : NaN,
        ptype: get('PROMTYPE'),
        fin: parseDate(get('FIN PROMO'))
      });
    });
    return { raw, skipped };
  }

  /* Un SKU peut apparaître plusieurs fois (2 promos) : on garde la promo active la plus basse.
     Active = se termine après aujourd'hui (une promo qui finit aujourd'hui s'enlève aujourd'hui). */
  function consolidate(raw, day) {
    const map = new Map();
    raw.forEach(r => {
      let it = map.get(r.sku);
      if (!it) {
        it = { sku: r.sku, ean: r.ean, name: r.name, fam: r.fam, ssf: r.ssf, stock: r.stock, base: r.base, promos: [] };
        map.set(r.sku, it);
      }
      if (!(it.base > 0) && r.base > 0) it.base = r.base;
      if (isFinite(r.stock) && !(it.stock >= r.stock)) it.stock = r.stock;
      if (r.promo > 0 && (!(r.base > 0) || r.promo < r.base)) it.promos.push({ v: r.promo, fin: r.fin, type: r.ptype });
    });
    const items = [];
    map.forEach(it => {
      const active = it.promos.filter(p => !p.fin || p.fin > day).sort((a, b) => a.v - b.v);
      const endToday = it.promos.filter(p => p.fin === day);
      it.promo = active.length ? active[0].v : null;
      it.fin = active.length ? active[0].fin : '';
      it.ptype = active.length ? active[0].type : '';
      it.endsToday = !active.length && endToday.length ? endToday[0] : null;
      delete it.promos;
      items.push(it);
    });
    return items;
  }

  /* ---------- Format de l'affiche (automatique, modifiable à la main) ---------- */
  const RX = {
    /* À part : seulement les vrais iPad (iPad, Air, Pro, A16…) et les Mac (MacBook Air/Pro = MBA/MBP, iMac…).
       Les accessoires qui contiennent « iPad » ou « MacBook » (claviers, étuis, Pencil…) ont un hook. */
    ipad: /\bIPAD\b/,
    mac: /\b(MACBOOK|MBA|MBP|MBN|IMAC|MAC ?MINI|MAC ?STUDIO|MAC ?PRO)\b/,
    device: /(\d+\s?(GB|GO|TB|TO)\b|WI-?FI|CELL|5G\b|\bM\d\b.*\b(CPU|GPU)|\d+\s?CPU)/,
    accessory: /\b(ETUI|ÉTUI|CASE|COVER|CVR|COV|FOLIO|KEYBOARD|CLAVIER|COMBO|PENCIL|STYLET|STYLUS|PROTECT\w*|VERRE|FILM|HOUSSE|SLEEVE|SACOCHE|SAC|CHARGEUR|CHARGER|ADAPT\w*|CABLE|CÂBLE|HUB|DOCK|SUPPORT|STAND|COQUE|TARGUS|QDOS|LOGITECH|ZAGG|OTTERBOX|BELKIN|FOR|POUR)\b/,
    phone: /\b(IPHONE|GALAXY (A|S|Z|M|XCOVER)\s?\d|GALAXY Z|PIXEL \d|PIXEL ?\d*A?\b(?!.*BUDS)|REDMI( NOTE)? ?\d|XIAOMI \d|POCO [A-Z]?\d|OPPO (FIND|RENO|A\d)|MOTO(ROLA)? (G|E|EDGE|RAZR)|HONOR \d|HONOR MAGIC|NOTHING PHONE|CMF PHONE|FAIRPHONE|SMARTPHONE|NOKIA \d|DORO|EMPORIA|CROSSCALL|ONEPLUS)/,
    notPhone: /\b(BUDS|WATCH|TAB|COQUE|ETUI|CASE|PROTECT|VERRE|CHARGEUR|CABLE|AIRPODS|BAND|FIT)\b/,
    hair: /(SECHE|SÈCHE|HAIR ?DRYER|SUPERSONIC|AIRSTRAIT|DRYER)/,
    speaker: /\b(ENCEINTE|SPEAKER|SOUNDLINK|BOOMBOX|PARTYBOX|FLIP \d|CHARGE \d|CLIP \d|JBL GO ?\d|XTREME|PULSE \d|GRIP|ACTON|STANMORE|WOBURN|EMBERTON|MIDDLETON|WILLEN|TUFTON|KILBURN|ULT FIELD|SRS|WONDERBOOM|MEGABOOM|BOOM \d|EVERBOOM|HOMEPOD|SONOS (ERA|ROAM|MOVE|FIVE)|ERA \d+|ROAM|BEOSOUND|BEOLIT|SOUNDCORE MOTION)\b/,
    printer: /\b(IMPRIMANTE|PRINTER|PIXMA|MAXIFY|DESKJET|ENVY|OFFICEJET|LASERJET|SMART TANK|ECOTANK|WORKFORCE|EXPRESSION|MFC|DCP-?|HL-?L|BROTHER)\b/,
    p70: /\b(DYSON|ASPIRATEUR|ASPI|VACUUM|LISSEUR|BOUCLEUR|AIRWRAP|CURL|BROSSE (SOUFFLANTE|A AIR|À AIR|CHAUFFANTE)|AIR ?STYLER|STYLER|STRAIGHT|DEFROISSEUR|DÉFROISSEUR|CENTRALE VAPEUR|FER A REPASSER|BLENDER|MIXEUR|BOUILLOIRE|GRILLE.?PAIN|FRITEUSE|AIR ?FRYER|AIRFRYER|ROBOT|EXTRACTEUR|CENTRIFUGEUSE|CAFE|CAFÉ|EXPRESSO|ESPRESSO|DOLCE GUSTO|TASSIMO|SENSEO|KRUPS|DELONGHI|DE'LONGHI|JURA|MELITTA|SAGE|KITCHENAID|MOULINEX|TEFAL|SEB|ROWENTA|CALOR|NINJA|SHARK|GHD|CUISEUR|YAOURTIERE|RACLETTE|FONDUE|GRILL|PLANCHA|GAUFRIER|CREPIERE|CRÊPIÈRE|TOASTER|WOK|SANDWICH|PURIFICATEUR|VENTILATEUR|CHAUFFAGE|HUMIDIFICATEUR)\b/,
    /* petites imprimantes photo et appareils instantanés : hook, pas l'affiche imprimante */
    photo: /\b(SELPHY|INSTAX|INSTAX MINI LINK|SPROCKET|ZINK|POLAROID|KODAK (STEP|SMILE|MINI|DOCK|PRINTOMATIC)|PRINTOMATIC|ZIP|IVY|LINK ?\d|PHOTO ?PRINTER|IMPRIMANTE PHOTO|IMPRIMANTE (DE POCHE|PORTABLE)|POCKET PRINTER|MINI ?PRINTER|LIENE|PHOMEMO|CP[ -]?1[0-9]{3})\b/,
    hook: /\b(NESPRESSO|VERTUO|INISSIA|ESSENZA|CITIZ|PIXIE|LATTISSIMA|CREATISTA|GRAN LATTISSIMA|RASOIR|SHAVER|TONDEUSE|BRAUN SERIES|ONEBLADE|BROSSE A DENTS|BROSSE À DENTS|SONICARE|ORAL-?B|IO \d|TETE|TÊTE|HX\d|BT\d|SH\d|QP\d)/
  };

  function autoFormat(it) {
    const n = ' ' + it.name.toUpperCase() + ' ';
    /* livres : jamais d'affiche, listés à la toute fin */
    if (LIVRES.includes(String(it.fam))) return { fmt: 'apart', kind: 'livre' };
    if ((RX.ipad.test(n) || RX.mac.test(n)) && !RX.accessory.test(n) && (RX.device.test(n) || RX.mac.test(n))) return { fmt: 'apart', kind: '' };
    if (RX.hook.test(n) || RX.photo.test(n)) return { fmt: 'hook', kind: '' };
    if (RX.hair.test(n) && !/AIRWRAP|LISSEUR|BOUCLEUR/.test(n)) return { fmt: 'long', kind: 'cheveux' };
    if (RX.phone.test(n) && !RX.notPhone.test(n)) return { fmt: 'p18', kind: '' };
    if (RX.printer.test(n)) return { fmt: 'long', kind: 'imprimante' };
    if (RX.speaker.test(n) && !/KEYS|CLAVIER|KEYBOARD|SOURIS|MOUSE|MX MASTER|MX ANYWHERE|MX VERTICAL|CASQUE|ECOUTEUR|ÉCOUTEUR|HEADPHONE|EARBUDS/.test(n)) return { fmt: 'long', kind: 'enceinte' };
    if (RX.p70.test(n)) return { fmt: 'p70', kind: PH.formats.isCafe(it) ? 'cafe' : '' };
    return { fmt: 'hook', kind: '' };
  }

  function overrides() {
    try { return JSON.parse(localStorage.getItem(KEY_FMT)) || {}; } catch (e) { return {}; }
  }
  function setOverride(sku, fmt, kind) {
    const o = overrides();
    o[sku] = fmt + ':' + (kind || '');
    try { localStorage.setItem(KEY_FMT, JSON.stringify(o)); } catch (e) { /* ignoré */ }
  }
  /* ---------- Prix adhérent −5 % : seulement sur les appareils électroniques ---------- */
  const NOADH = {
    earbuds: /(ECOUTEUR|ÉCOUTEUR|EARBUDS?|EARPHONES?|IN-EAR|INTRA|\bBUDS\b|AIRPODS|\bTWS\b|TRUE WIRELESS|EARPODS)/,
    wired: /(FILAIRE|\bWIRED\b|\bJACK\b|EARPODS|LIGHTNING|\bUSB-?C\b)/,
    accessory: /\b(COQUE|ETUI|ÉTUI|CASE|COVER|CVR|COV|FOLIO|HOUSSE|SACOCHE|SLEEVE|SAC|PROTECT\w*|VERRE|FILM|CABLE|CÂBLE|CORDON|RALLONGE|ADAPTATEUR|ADAPTER|ADAPT|CHARGEUR|CHARGER|PRISE|PLUG|SECTEUR|ALIMENTATION|SUPPORT|STAND|HOLDER|TREPIED|TRÉPIED|PERCHE|CLE USB|CLÉ USB|USB STICK|FLASH DRIVE|HUB|CARTE SD|MICRO ?SD\w*|SDXC|SDHC|CARTE MEMOIRE|CARTE MÉMOIRE|CARTOUCHES?|CARTRIDGES?|ENCRE|INK|TONER|PAPIER|BROSSETTES?|RECHARGES?|LAMES?|MOUSSEUR|FILTRES?|DETARTRANT|DÉTARTRANT|PILES?|DRAGONNE|BRACELET|STRAP|PACK SQ|INSTAX MINI FILM|CLAVIERS?|KEYBOARDS?|KEYS|K2GO|COMBO TOUCH|SOURIS|MOUSE|MX MASTER|MX ANYWHERE|MX VERTICAL|TRACKPAD|TAPIS|STYLETS?|STYLUS|PENCIL|CRAYON|WEBCAM|MANETTES?|CONTROLLER|DUALSENSE|JOY-?CON|JOYSTICK|VOLANT|POWER ?BANK|BATTERIE EXTERNE|BATTERIES?|DOCK|STATION D'ACCUEIL|AIRTAG|SMARTTAG|TELECOMMANDE|TÉLÉCOMMANDE|OBJECTIF|ACCESSOIRES?)\b/,
    heads: /(TETES?|TÊTES?) (DE )?(BROSSE|RASOIR|RECHANGE)|BROSSETTE|HEADS?\b/
  };
  const LIVRES = ['5001', '5005', '5011', '5012'], JEUX = ['3100', '3101', '3102'];
  /* renvoie true si l'article a droit au prix adhérent −5 % */
  function autoAdh(it) {
    const n = ' ' + String(it.name || '').toUpperCase() + ' ';
    if (LIVRES.includes(String(it.fam)) || JEUX.includes(String(it.fam))) return false;
    if (NOADH.earbuds.test(n)) {
      if (NOADH.wired.test(n)) return false;          /* écouteurs filaires */
      return !(it.base > 0 && it.base < 30);          /* écouteurs d'entrée de gamme (< 30.-) */
    }
    if (NOADH.heads.test(n)) return false;
    if (NOADH.accessory.test(n)) return false;
    return true;
  }
  function adhOf(it) {
    const o = overrides()['adh:' + it.sku];
    if (o === 'oui') return true;
    if (o === 'non') return false;
    return autoAdh(it);
  }
  function setAdh(sku, yes) {
    const o = overrides();
    o['adh:' + sku] = yes ? 'oui' : 'non';
    try { localStorage.setItem(KEY_FMT, JSON.stringify(o)); } catch (e) { /* ignoré */ }
  }

  function formatOf(it) {
    const o = overrides()[it.sku];
    if (o) { const [fmt, kind] = o.split(':'); return { fmt, kind: kind || '', manual: true }; }
    return autoFormat(it);
  }

  /* ---------- Fichiers de référence ---------- */
  function loadSnaps() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(s) ? s : []; } catch (e) { return []; }
  }
  function saveSnaps(snaps) {
    try { localStorage.setItem(KEY, JSON.stringify(snaps)); return true; }
    catch (e) { return false; }
  }
  /* compact : sku → [prix de base, promo, fin, nom, ean, fam, ssf] */
  function pack(items, day) {
    const m = {};
    items.forEach(it => { m[it.sku] = [it.base, it.promo, it.fin, it.name, it.ean, it.fam, it.ssf]; });
    return { day, n: items.length, items: m };
  }
  /* référence = dernier fichier d'un jour précédent (un 2e import le même jour se compare au même fichier) */
  function reference(day) {
    const s = loadSnaps().filter(x => x.day < day).sort((a, b) => (a.day < b.day ? 1 : -1));
    return s[0] || null;
  }
  /* Fichiers gardés en mémoire (du plus ancien au plus récent) */
  function info() {
    return loadSnaps().map(x => ({ day: x.day, n: x.n }));
  }
  function reset() { try { localStorage.removeItem(KEY); localStorage.removeItem(KEY_KNOWN); } catch (e) { /* ignoré */ } }
  function loadKnown() { try { return JSON.parse(localStorage.getItem(KEY_KNOWN)) || {}; } catch (e) { return {}; } }
  function saveKnown(items, day) {
    const k = loadKnown();
    items.forEach(it => { const o = k[it.sku]; if (!o || o[3] <= day) k[it.sku] = [it.base, it.promo, it.fin, day]; });
    try { localStorage.setItem(KEY_KNOWN, JSON.stringify(k)); } catch (e) { /* mémoire pleine : tant pis */ }
  }
  /* dernier prix connu d'un SKU avant ce jour, hors fichier de référence (absent de l'export d'hier) */
  function olderPrice(sku, day, refDay, known) {
    const snaps = loadSnaps().filter(x => x.day < day && x.day !== refDay).sort((a, b) => (a.day < b.day ? 1 : -1));
    for (const sn of snaps) { const v = sn.items[sku]; if (v) return { base: v[0], promo: v[1], fin: v[2], day: sn.day }; }
    const v = known[sku];
    if (v && v[3] < day) return { base: v[0], promo: v[1], fin: v[2], day: v[3] };
    return null;
  }
  function undoDay(d) {
    saveSnaps(loadSnaps().filter(x => x.day !== d));
  }
  /* Article dans le fichier de prix le plus récent qui le contient */
  /* articles du dernier fichier */
  function liveItems() {
    const snaps = loadSnaps().sort((a, b) => (a.day < b.day ? 1 : -1));
    if (!snaps.length) return [];
    const day = today();
    return Object.entries(snaps[0].items).map(([sku, p]) => ({ sku, base: p[0], promo: p[2] && p[2] <= day ? 0 : p[1], fin: p[2], name: p[3], ean: p[4], fam: p[5], stock: 1 }))
      .filter(x => x.base > 0);
  }
  function lookup(sku) {
    sku = String(sku || '').replace(/\D/g, '');
    const snaps = loadSnaps().sort((a, b) => (a.day < b.day ? 1 : -1));
    for (const s of snaps) {
      const p = s.items[sku];
      if (p) return { sku, base: p[0], promo: p[1], fin: p[2], name: p[3], ean: p[4], fam: p[5], ssf: p[6], day: s.day };
    }
    return null;
  }

  /* Date du fichier d'après son nom : « prix 12.12.txt », « 11-12-2026.txt »… (sinon : vide) */
  function dayFromName(name) {
    const m = String(name || '').match(/(\d{1,2})[._\- ](\d{1,2})(?:[._\- ](\d{2,4}))?/);
    if (!m) return '';
    const dd = +m[1], mm = +m[2];
    if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return '';
    let y = m[3] ? +m[3] : new Date().getFullYear();
    if (y < 100) y += 2000;
    if (!m[3]) {   /* sans année : la date la plus récente qui n'est pas dans le futur */
      const t = new Date();
      if (new Date(y, mm - 1, dd) > new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) y--;
    }
    return y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }

  const same = (a, b) => (a == null || !(a > 0)) ? (b == null || !(b > 0)) : Math.abs(a - (b || 0)) < 0.005;

  /* ---------- Comparaison ---------- */
  function compare(items, day) {
    const ref = reference(day);
    const prev = ref ? ref.items : null;
    const jobs = [];      /* affiches à faire */
    const ended = [];     /* fins de promo (dernière page, pour info) */
    const apart = [];     /* iPad / Mac : faits à part */
    let ignored = 0, demo = 0;
    /* familles présentes dans le fichier de référence : un article d'une famille absente
       hier n'est pas un « nouvel article », c'est la famille qui manquait dans l'export */
    const prevFams = new Set(prev ? Object.values(prev).map(v => String(v[5] || '')) : []);
    const missFam = {};
    const known = prev ? loadKnown() : {};
    let back = 0;

    items.forEach(it => {
      if (!(it.base > 0) || !(it.stock >= 1)) { ignored++; return; }
      /* appareils de démo (« DEMO » dans le nom) : pas d'affiche */
      if (/\bD[EÉ]MO\b/i.test(it.name)) { demo++; return; }
      const p = prev ? prev[it.sku] : null;
      let was = p ? { base: p[0], promo: p[1], fin: p[2] } : null;
      /* absent du fichier de référence mais connu avant (stock 0 ce jour-là) : on compare au dernier prix connu */
      if (!was && prev) { was = olderPrice(it.sku, day, ref.day, known); if (was) back++; }
      const reasons = [];
      let needStd = false, needBp = false;

      if (!was && prev && it.fam && !prevFams.has(String(it.fam))) {
        missFam[it.fam] = (missFam[it.fam] || 0) + 1;
        return;
      }
      if (!was) {
        needStd = true;
        needBp = it.promo > 0;
        reasons.push(prev ? 'nouvel article' : 'point 0');
      } else {
        if (!same(was.base, it.base)) {
          needStd = true;
          reasons.push(`prix de base ${P.fmt(was.base)} → ${P.fmt(it.base)}`);
          if (it.promo > 0) needBp = true;            /* le prix barré du bon plan change aussi */
        }
        if (it.promo > 0 && !same(was.promo, it.promo)) {
          needBp = true;
          reasons.push(was.promo > 0 ? `promo ${P.fmt(was.promo)} → ${P.fmt(it.promo)}` : `nouvelle promo ${P.fmt(it.promo)}`);
        }
      }

      /* fin de promo : se termine aujourd'hui, ou a disparu depuis le dernier fichier */
      if (it.endsToday) ended.push({ ...it, oldPromo: it.endsToday.v, finDay: it.endsToday.fin });
      else if (was && was.promo > 0 && !(it.promo > 0) && !(was.fin && was.fin <= ref.day)) {
        ended.push({ ...it, oldPromo: was.promo, finDay: was.fin });
      }

      if (!needStd && !needBp) return;
      const f = formatOf(it);
      if (f.fmt === 'apart') { apart.push({ ...it, reasons, livre: f.kind === 'livre' }); return; }
      const common = { sku: it.sku, ean: it.ean, name: it.name, fam: it.fam, ssf: it.ssf, fmt: f.fmt, kind: f.kind, noAdh: !adhOf(it), why: reasons.join(' · ') };
      if (needStd) jobs.push({ ...common, type: 'std', newPrice: it.base, oldPrice: NaN });
      if (needBp) jobs.push({ ...common, type: 'bp', newPrice: it.promo, oldPrice: it.base, fin: it.fin });
    });
    return { jobs, ended, apart, ignored, demo, missFam, back, point0: !prev, refDay: ref ? ref.day : '' };
  }

  /* Import complet : lit, compare, enregistre le fichier du jour comme nouvelle référence */
  async function importFile(file, day) {
    const txt = await fileText(file);
    return importText(txt, day);
  }
  function importText(txt, day) {
    day = day || today();
    const { raw, skipped } = parseText(txt);
    if (!raw.length) throw new Error('aucun article trouvé (le fichier doit contenir les colonnes SKU, SKU DESC, PRIX…)');
    const items = consolidate(raw, day);
    const res = compare(items, day);
    saveKnown(items, day);
    const snaps = loadSnaps().filter(x => x.day !== day);
    snaps.push(pack(items, day));
    snaps.sort((a, b) => (a.day < b.day ? -1 : 1));
    while (snaps.length > 3) snaps.shift();
    res.saved = saveSnaps(snaps);
    res.lines = raw.length;
    res.items = items.length;
    res.list = items;
    res.skipped = skipped;
    res.day = day;
    return res;
  }

  return { reference, liveItems, lookup, adhOf, importFile, importText, parseText, consolidate, compare, info, reset, undoDay, dayFromName, setOverride, setAdh, autoAdh, autoFormat, formatOf, showDate, today };
})();

/* ---------- Dernière page du PDF : fins de promo + articles faits à part ---------- */
PH.infoPage = (function () {
  const P = PH.pricing;
  const PER = 46;
  const F = '"PHGilroy", "PHOutfit", "Outfit", "Poppins", Arial, sans-serif';

  function lines(info) {
    const out = [];
    const S = PH.stock;
    if (info.ended && info.ended.length) {
      out.push({ h: `FINS DE PROMO — ${S.showDate(info.day)} (pour info : enlever le prix rouge, pas d'affiche)` });
      out.push({ th: ['SKU', 'ARTICLE', 'PROMO', 'PRIX NORMAL', 'FIN'] });
      info.ended.forEach(e => out.push({ td: [e.sku, e.name, P.fmt(e.oldPromo), P.fmt(e.base), S.showDate(e.finDay)] }));
    }
    const groups = [
      ['À FAIRE À PART (iPad / Mac)', (info.apart || []).filter(e => !e.livre)],
      ['LIVRES (pas d\'affiche hook)', (info.apart || []).filter(e => e.livre)]
    ];
    groups.forEach(([title, list]) => {
      if (!list.length) return;
      if (out.length) out.push({ gap: true });
      out.push({ h: title });
      out.push({ th: ['SKU', 'ARTICLE', 'PRIX', 'PROMO', 'CHANGEMENT'] });
      list.forEach(e => out.push({ td: [e.sku, e.name, P.fmt(e.base), e.promo > 0 ? P.fmt(e.promo) : '', (e.reasons || []).join(', ')] }));
    });
    return out;
  }

  function draw(ctx, page) {
    const X = [12, 32, 118, 142, 170], RIGHT = 198;
    let y = 16;
    ctx.textBaseline = 'alphabetic';
    page.lines.forEach(l => {
      if (l.gap) { y += 4; return; }
      if (l.h) {
        ctx.fillStyle = '#c90c0f';
        ctx.fillRect(10, y - 4.6, 190, 6.4);
        ctx.fillStyle = '#fff';
        ctx.font = `900 3.6px ${F}`;
        ctx.textAlign = 'left';
        ctx.fillText(l.h, 12, y);
        y += 7;
        return;
      }
      const cells = l.th || l.td;
      ctx.fillStyle = '#000';
      ctx.font = `${l.th ? 700 : 400} 3.1px ${F}`;
      cells.forEach((c, i) => {
        let s = String(c || '');
        const maxW = (X[i + 1] || RIGHT) - X[i] - 2;
        while (s.length > 2 && ctx.measureText(s).width > maxW) s = s.slice(0, -2);
        if (s !== String(c || '')) s = s.replace(/.$/, '…');
        ctx.fillText(s, X[i], y);
      });
      ctx.strokeStyle = l.th ? '#000' : '#ccc';
      ctx.lineWidth = l.th ? 0.3 : 0.15;
      ctx.beginPath();
      ctx.moveTo(10, y + 1.6);
      ctx.lineTo(200, y + 1.6);
      ctx.stroke();
      y += 5.6;
    });
  }

  return { lines, draw, PER };
})();
