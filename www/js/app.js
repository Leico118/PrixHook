/* PrixHook — interface (saisie, liste, import, réglages, aperçu) */
(function () {
  const P = PH.pricing, R = PH.render, X = PH.exporter;
  const VERSION = '0.18.7';
  const KEY = 'prixhook.v2';
  const DEF = { cut: true, promo: 'bp' };

  let state = { tags: [], settings: { ...DEF }, info: null, pending: null };
  let editId = null;

  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* ---------- Stockage ---------- */
  /* Jour courant « aaaa-mm-jj » : les hooks d'un autre jour sont effacés à l'ouverture */
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function load() {
    state.tags = [];
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.tags)) {
        /* seulement les hooks faits aujourd'hui (plus d'exemple ni de reliquat des jours précédents) */
        state.tags = s.tags.filter(t => t.day === today());
        state.settings = { ...DEF, ...(s.settings || {}) };
        /* affiches, dernière page et analyse : seulement celles d'aujourd'hui (pas de restes des jours précédents) */
        state.info = s.info && s.info.at === today() ? s.info : null;
        /* un import pas encore créé est gardé même les jours suivants, pour ne perdre aucun changement */
        state.pending = s.pending && (s.pending.at === today() || s.pending.created === false) ? s.pending : null;
      }
    } catch (e) { /* stockage indisponible */ }
    save();
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignoré */ }
  }

  /* ---------- Normalisation (formulaire + import JSON) ---------- */
  function normalize(o) {
    const pctRaw = o.pct ?? o.remise;
    const pct = pctRaw === '' || pctRaw === null || pctRaw === undefined
      ? null : parseInt(String(pctRaw).replace(/\D/g, ''), 10);
    const type = ['std', 'bp', 'bf'].includes(o.type) ? o.type : 'bf';
    return {
      id: o.id || uid(),
      type,
      day: today(),
      name: cleanText(o.name ?? o.nom),
      ref: String(o.ref ?? '').trim(),
      sku: String(o.sku ?? '').trim(),
      oldPrice: P.parse(o.oldPrice ?? o.prixBarre),
      newPrice: P.parse(o.newPrice ?? o.prixFinal),
      pct: isFinite(pct) ? pct : null,
      validity: String(o.validity ?? o.validite ?? '').trim(),
      copies: Math.max(1, Math.min(99, parseInt(o.copies ?? o.exemplaires, 10) || 1)),
      fmt: ['hook', 'long', 'p70', 'p18', 'noel', 'sol', 's30'].includes(o.fmt) ? o.fmt : 'hook',
      kind: String(o.kind ?? ''),
      sub: String(o.sub ?? '').trim(),
      upto: P.parse(o.upto) > 0 ? P.parse(o.upto) : null,
      sol: o.sol === true || o.sol === 'true',
      ean: String(o.ean ?? '').replace(/\D/g, ''),
      specs: Array.isArray(o.specs) ? o.specs.map(x => String(x || '').trim())
        : String(o.specs ?? '').split('\n').map(x => x.trim()),
      cat: String(o.cat || ''),
      labels: Array.isArray(o.labels) ? o.labels.map(x => String(x || '').trim())
        : String(o.labels ?? '').split('\n').map(x => x.trim()).filter((x, i, a) => a.some(Boolean)),
      noAdh: o.noAdh === true || o.noAdh === 'on' || o.noAdh === 'true',
      src: o.src || '',
      why: o.why || '',
      check: Array.isArray(o.check) && o.check.length ? o.check : undefined
    };
  }

  /* Nom : uniquement lettres, chiffres, espaces, virgules, points et apostrophes */
  /* Thème des bons plans : les affiches « bon plan » sortent en Soldes, Noël ou Black Friday.
     Les prix de base (standard) ne changent pas. Rien n'est modifié dans la liste. */
  const PROMO = { bp: 'Bon plan (normal)', sol: 'Soldes', noel: 'Bon plan Noël', bf: 'Black Friday' };
  function themed(tags) {
    const th = state.settings.promo || 'bp';
    if (th === 'bp') return tags;
    return tags.map(t => {
      if (R.typeOf(t) !== 'bp' || t.fmt === 'sol' || t.fmt === 's30' || t.fmt === 'noel' || t.sol) return t;
      /* Soldes : même format qu'avant (hook, long, 70×140), modèle Soldes ; 18×18 → affiche Soldes A4 */
      if (th === 'sol') return t.fmt === 'p18' ? { ...t, fmt: 'sol', kind: '' } : { ...t, sol: true };
      if (th === 'noel') return { ...t, fmt: 'noel', kind: '' };
      if (th === 'bf') return P.parse(t.oldPrice) > P.parse(t.newPrice) ? { ...t, type: 'bf', fmt: 'hook', pct: null } : t;
      return t;
    });
  }

  function cleanText(s) {
    return String(s ?? '')
      .replace(/\u2019/g, "'")
      .replace(/[^A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF0-9,.'\-\/"+&() ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isValid(t) {
    if (t.fmt === 'sol' && t.kind === 'cat') return !t.name ? 'La catégorie est obligatoire (ex. ASPIRATION).' : t.upto > 0 ? '' : 'Le pourcentage « jusqu\'à » est obligatoire.';
    if (!t.name) return 'Le nom du produit est obligatoire.';
    if (t.type === 'std') return t.newPrice > 0 ? '' : 'Le prix est obligatoire.';
    if (t.type === 'bp') {
      if (!(t.newPrice > 0)) return 'Le prix bon plan est obligatoire.';
      if (t.oldPrice > 0 && !(t.oldPrice > t.newPrice)) return 'Le prix barré doit être plus élevé que le prix bon plan.';
      return '';
    }
    if (!(t.oldPrice > 0 && t.newPrice > 0)) return 'Prix barré et prix final obligatoires.';
    return '';
  }

  /* ---------- Formulaire ---------- */
  const form = () => $('#form');

  function readForm() {
    const o = Object.fromEntries(new FormData(form()).entries());
    if (editId) o.id = editId;
    const [fmt, kind] = String(o.fmtk || 'hook:').split(':');
    o.fmt = fmt; o.kind = kind || '';
    if (editId) { const old = state.tags.find(x => x.id === editId); if (old) { o.src = old.src; o.why = old.why; } }
    o.sol = $('#themeSel').value === 'sol' && ['hook', 'long', 'p70'].includes(fmt);
    const t = normalize(o);
    if (t.type === 'std') t.oldPrice = NaN;
    return t;
  }

  /* Type d'affiche → formats proposés */
  const F_LONG = [['long:cheveux', 'Long — sèche-cheveux'], ['long:enceinte', 'Long — enceinte'], ['long:imprimante', 'Long — imprimante']];
  const F_BASE = [['hook:', 'Hook 90 × 40'], ...F_LONG, ['p70:', '70 × 140'], ['p70:cafe', '70 × 140 — machine à café'], ['p18:', '18 × 18 — téléphone']];
  const THEME_FMTS = {
    std: F_BASE,
    bp: F_BASE,
    sol: [['hook:', 'Hook 90 × 40'], ...F_LONG, ['p70:', '70 × 140'], ['s30:', '30 × 30 (carré)'], ['sol:', 'A4 — produit'], ['sol:cat', 'A4 — catégorie (jusqu\'à −… %)']],
    noel: [['noel:', 'A4']],
    bf: [['hook:', 'Hook 90 × 40']]
  };
  function themeOf(t) {
    if (t.type === 'std') return 'std';
    if (t.type === 'bf') return 'bf';
    if (t.fmt === 'noel') return 'noel';
    if (t.fmt === 'sol' || t.fmt === 's30' || t.sol) return 'sol';
    return 'bp';
  }
  function setTheme(th, fmtk) {
    const f = form();
    $('#themeSel').value = th;
    const cur = fmtk || f.fmtk.value;
    const list = THEME_FMTS[th] || F_BASE;
    f.fmtk.innerHTML = list.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    f.fmtk.value = list.some(([v]) => v === cur) ? cur : list[0][0];
    setType(th === 'std' ? 'std' : th === 'bf' ? 'bf' : 'bp');
    syncPriceMenus();
  }
  /* menus visibles : Prix (Fnac / adhérent / Promotion…) puis, pour une promotion, le type de promotion */
  function syncPriceMenus() {
    const th = $('#themeSel').value, f = form();
    if (th === 'std') $('#priceSel').value = f.noAdh.checked ? 'fnac' : 'adh';
    else { $('#priceSel').value = 'promo'; $('#promoSel').value = th; }
    $('#promoLab').hidden = th === 'std';
  }

  function setType(type) {
    const f = form();
    f.type.value = type;
    f.classList.remove('is-std', 'is-bp', 'is-bf');
    f.classList.add('is-' + type);
    updateFmt();
    $$('#typeSeg button').forEach(b => b.classList.toggle('on', b.dataset.type === type));
    f.querySelector('.new-l').textContent = type === 'std' ? 'Prix' : type === 'bp' ? 'Prix bon plan' : 'Prix final';
    updateCalc();
  }

  /* Grands formats : EAN + caractéristiques (intitulés des cases du modèle) */
  function updateFmt() {
    const f = form();
    const [fmt, kind] = String(f.fmtk.value || 'hook:').split(':');
    /* A4 Noël : toujours un bon plan */
    if ((fmt === 'noel' || fmt === 'sol' || fmt === 's30') && f.type.value !== 'bp') { setType('bp'); return; }
    f.classList.toggle('is-noel', fmt === 'noel' || fmt === 'sol');
    f.classList.toggle('is-sol', fmt === 'sol');
    f.classList.toggle('is-solcat', fmt === 'sol' && kind === 'cat');
    f.name.placeholder = fmt === 'sol' && kind === 'cat' ? 'ASPIRATION' : 'IPAD AIR 11 WIFI 128';
    const big = fmt !== 'hook' && fmt !== 'noel' && fmt !== 'sol' && f.type.value !== 'bf';
    f.classList.toggle('is-big', big);
    f.classList.toggle('is-p70', big && fmt === 'p70');
    const own = f.labels.value.split('\n').map(x => x.trim());
    const labels = big ? PH.formats.slotLabels(fmt, kind, f.name.value, own.some(Boolean) ? own : null, f.cat.value) : [];
    $('#specHint').textContent = labels.length ? 'Cases : ' + labels.map((l, i) => (i + 1) + '. ' + l).join(' · ') : (big ? 'Ce modèle n\'a pas de case à remplir.' : '');
  }

  function fillForm(t) {
    const f = form();
    f.reset();
    ['name', 'sku', 'ref', 'oldPrice', 'newPrice', 'validity', 'copies', 'ean', 'sub', 'upto'].forEach(k => { f[k].value = t[k] ?? ''; });
    f.specs.value = (t.specs || []).join('\n').replace(/\n+$/, '');
    f.labels.value = (t.labels || []).join('\n').replace(/\n+$/, '');
    f.noAdh.checked = !!t.noAdh;
    syncPriceMenus();
    f.cat.value = t.cat || '';
    f.pct.value = t.pct ?? '';
    setTheme(themeOf(t), (t.fmt || 'hook') + ':' + (t.kind || ''));
    if (f.fmtk.selectedIndex < 0) setTheme(themeOf(t), (t.fmt || 'hook') + ':');
  }

  function resetForm() {
    editId = null;
    const th = $('#themeSel').value || 'std', fk = form().fmtk.value;
    form().reset();
    setTheme(th, fk);
    $('#submitBtn').textContent = 'Ajouter le hook';
    $('#cancelEdit').hidden = true;
    $('#formMsg').textContent = '';
    updateCalc();
  }

  function updateCalc() {
    const f = form();
    const type = f.type.value;
    const o = P.parse(f.oldPrice.value), n = P.parse(f.newPrice.value);
    let html = '';
    if (type === 'std') html = n > 0 ? `Prix adhérent −5 % : <b>${P.fmt(P.member(n))}</b>` : '';
    else if (type === 'bp') html = o > n && n > 0 ? `Soit <b>−${P.fmt(o - n)}</b> de remise immédiate`
      : n > 0 ? 'Sans prix barré : seul le prix bon plan est affiché.' : '';
    else html = o > 0 && n > 0 ? `Remise calculée : <b>−${P.discountPct(o, n)} %</b> (économie ${P.fmt(o - n)})` : '';
    $('#calcBf').innerHTML = html;
  }

  function onSubmit(e) {
    e.preventDefault();
    const t = readForm();
    const err = isValid(t);
    if (err) { $('#formMsg').textContent = err; return; }
    if (t.sku && t.type !== 'bf') {
      const prevTag = editId ? state.tags.find(x => x.id === editId) : null;
      if (!prevTag || !!prevTag.noAdh !== !!t.noAdh) {
        PH.stock.setAdh(t.sku, !t.noAdh);
        state.tags.forEach(x => { if (x.sku === t.sku && x.type !== 'bf') x.noAdh = t.noAdh; });
      }
      const old = prevTag;
      if (!old || old.fmt !== t.fmt || old.kind !== t.kind) {
        PH.stock.setOverride(t.sku, t.fmt, t.kind);
        /* même article (standard + bon plan) : même format */
        state.tags.forEach(x => { if (x.sku === t.sku && x.type !== 'bf') { x.fmt = t.fmt; x.kind = t.kind; } });
      }
    }
    if (editId) {
      const i = state.tags.findIndex(x => x.id === editId);
      if (i >= 0) state.tags[i] = t;
    } else {
      state.tags.push(t);
    }
    save();
    resetForm();
    renderAll();
  }

  /* ---------- Liste ---------- */
  function renderList() {
    const list = $('#list');
    $('#count').textContent = `(${state.tags.length} · ${R.expand(state.tags).length} ex.)`;
    if (!state.tags.length) {
      list.innerHTML = '<li class="empty-li">Aucun hook pour l\'instant.</li>';
      return;
    }
    const PILL = { std: '<span class="pill std">STD</span>', bp: '<span class="pill bp">BON PLAN</span>', bf: '<span class="pill bf">BF</span>' };
    const FMT = { hook: 'HOOK', long: 'ALLONGÉ', p70: '70×140', p18: '18×18', noel: 'A4 NOËL', sol: 'SOLDES', s30: '30×30' };
    list.innerHTML = state.tags.map(t => {
      const ok = R.valid(t);
      let info;
      if (!ok) info = 'Prix manquants : touche ✎ pour compléter';
      else if (t.fmt === 'sol' && t.kind === 'cat') info = `Jusqu'à −${t.upto} % · ×${t.copies}`;
      else if (t.type === 'std') info = `<b>${P.fmt(t.newPrice)}</b> · adhérent ${P.fmt(P.member(t.newPrice))} · ×${t.copies}`;
      else if (t.type === 'bp') info = t.oldPrice > t.newPrice
        ? `<s>${P.fmt(t.oldPrice)}</s> → <b>${P.fmt(t.newPrice)}</b> · soit −${P.fmt(t.oldPrice - t.newPrice)} · ×${t.copies}`
        : `<b>${P.fmt(t.newPrice)}</b> · bon plan sans prix barré · ×${t.copies}`;
      else info = `<s>${P.fmt(t.oldPrice)}</s> → <b>${P.fmt(t.newPrice)}</b> · −${t.pct ?? P.discountPct(t.oldPrice, t.newPrice)} % · ×${t.copies}`;
      const warn = t.check ? `<div class="li-warn">⚠ À vérifier : ${R.esc(t.check.join(', '))}</div>` : '';
      const why = t.why ? `<div class="li-why">${R.esc(t.why)}</div>` : '';
      const fp = t.type === 'bf' ? '' : `<div class="pill fmt">${FMT[t.fmt] || 'HOOK'}</div>` + (t.type === 'std' && t.noAdh ? '<div class="pill fmt">SANS −5 %</div>' : '');
      return `<li data-id="${t.id}" class="${ok ? '' : 'bad'}${t.check ? ' warn' : ''}">
        <div>${t.sol || t.fmt === 'sol' || t.fmt === 's30' || (t.type === 'bp' && state.settings.promo === 'sol') ? '<span class="pill bp">SOLDES</span>' : t.fmt === 'noel' ? '<span class="pill bp">NOËL</span>' : (PILL[t.type] || PILL.bf)}${fp}</div>
        <div class="li-main">
          <div class="li-name">${R.esc(t.name || '(sans nom)')}</div>
          <div class="li-info">${info}</div>${why}${warn}
        </div>
        <div class="li-act">
          <button data-act="edit" title="Modifier">✎</button>
          <button data-act="dup" title="Dupliquer">⧉</button>
          <button data-act="del" title="Supprimer">✕</button>
        </div></li>`;
    }).join('');
  }

  function onListClick(e) {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.closest('li').dataset.id;
    const i = state.tags.findIndex(t => t.id === id);
    if (i < 0) return;
    const act = btn.dataset.act;
    if (act === 'edit') {
      editId = id;
      fillForm(state.tags[i]);
      $('#submitBtn').textContent = 'Mettre à jour';
      $('#cancelEdit').hidden = false;
      $('#formCard').open = true;
      form().scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (act === 'dup') state.tags.splice(i + 1, 0, { ...state.tags[i], id: uid() });
    if (act === 'del') state.tags.splice(i, 1);
    save();
    renderAll();
  }

  /* ---------- Effacer tout (confirmation en deux appuis) ---------- */
  let clearArmed = null;
  function onClearAll() {
    const btn = $('#clearAll');
    if (!state.tags.length) return;
    if (!clearArmed) {
      btn.textContent = 'Confirmer ?';
      clearArmed = setTimeout(() => { clearArmed = null; btn.textContent = 'Tout effacer'; }, 3000);
      return;
    }
    clearTimeout(clearArmed);
    clearArmed = null;
    btn.textContent = 'Tout effacer';
    state.tags = [];
    state.info = null;
    save();
    renderAll();
  }

  /* ---------- Aperçu (canvas, identique au PDF) ---------- */
  let previewJob = 0;

  async function renderPreview() {
    const job = ++previewJob;
    const pages = R.paginate(themed(state.tags), state.info);
    $('#pageCount').textContent = `(${pages.length})`;
    await R.fontsReady();
    if (job !== previewJob) return;
    const sheet = $('#sheet');
    sheet.innerHTML = '';
    const res = Math.min(8, 4 * (window.devicePixelRatio || 1));
    pages.forEach(page => {
      const c = R.drawPage(page, res, state.settings.cut);
      c.className = 'page-canvas';
      sheet.appendChild(c);
    });
  }

  function fitPreview() { /* l'aperçu s'adapte seul à la largeur */ }

  function renderAll() {
    renderList();
    renderPreview();
  }

  function fileName() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `PrixHook-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.pdf`;
  }

  /* Boutons d'envoi quand le PDF est découpé en parties (mail : ~20 Mo max par envoi) */
  function showLots(lots, saved) {
    const msg = $('#pdfMsg');
    const mo = b => (b / 1048576).toFixed(1).replace('.', ',') + ' Mo';
    if (saved) {
      const where = lots[0].where || 'fichiers temporaires';
      msg.innerHTML = `PDF enregistré${lots.length > 1 ? ` en ${lots.length} parties` : ''} : ${R.esc(where)}<br>` +
        lots.map(l => `<small>${R.esc(l.name)} — pages ${l.from}–${l.to} (${mo(l.bytes)})</small>`).join('<br>') +
        (lots.some(l => l.uri || l.file) ? '<div class="lot-list">' + lots.map((l, i) => `<button type="button" class="ghost lot-btn" data-lot="${i}">📤 ${l.label || 'Envoyer'} · p. ${l.from}–${l.to}</button>`).join('') + '</div>' : '');
    } else {
      msg.innerHTML = (lots.length > 1
        ? `Gros PDF : découpé en <b>${lots.length} parties</b> (une par mail, limite ~20 Mo). Envoie-les une par une :`
        : 'PDF prêt :') +
        '<div class="lot-list">' + lots.map((l, i) => `<button type="button" class="${i === 0 ? 'primary' : 'ghost'} lot-btn" data-lot="${i}">📤 ${l.label || 'Envoyer le PDF'} · pages ${l.from}–${l.to} · ${mo(l.bytes)}</button>`).join('') + '</div>';
    }
    msg.querySelectorAll('.lot-btn').forEach(b => b.addEventListener('click', async () => {
      const l = lots[+b.dataset.lot];
      try { await X.shareLot(l); b.textContent = '✓ ' + b.textContent.replace(/^📤 |^✓ /, ''); b.className = 'ghost lot-btn'; }
      catch (e) { /* annulé */ }
    }));
  }

  async function onPdf(mode) {
    const msg = $('#pdfMsg'), btn = mode === 'save' ? $('#saveBtn') : $('#pdfBtn');
    if (!state.tags.some(R.valid) && !state.info) { msg.textContent = 'Aucune affiche complète à exporter.'; return; }
    btn.disabled = true;
    try {
      const res = await X.pdf(R.paginate(themed(state.tags), state.info), state.settings.cut, fileName(), (i, n) => { msg.textContent = `Génération de la page ${i}/${n}…`; }, mode);
      if (res.saved || res.lots.length > 1) showLots(res.lots, res.saved);
      else msg.textContent = 'PDF prêt.';
    } catch (e) {
      if (e && e.tap && e.lots) { showLots(e.lots, false); return; }
      const m = e && e.message ? e.message : String(e);
      msg.textContent = /cancel/i.test(m) ? 'Partage annulé.' : 'Erreur : ' + m;
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------- Onglets ---------- */
  function setTab(name) {
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    $$('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + name));
  }

  /* ---------- Démarrage ---------- */
  /* ---------- Fichier de stock ---------- */
  /* Import = analyse seulement. Les affiches ne sont créées qu'avec « Créer les affiches ». */
  const ST = PH.stock;
  const F_NAME = { hook: 'hooks', long: 'allongés', p70: '70×140', p18: '18×18', noel: 'A4 Noël', sol: 'Soldes', s30: 'Soldes 30×30' };

  function stockRef() {
    const snaps = ST.info();
    const day = $('#stDay').value || ST.today();
    const ref = ST.reference(day);
    const box = $('#stRef');
    if (!snaps.length) { box.innerHTML = '<b>📂 Fichiers en mémoire</b><br>Aucun : le prochain fichier sera le point 0 (toutes les affiches).'; return; }
    const rows = snaps.map(x => {
      let tag = '';
      if (ref && x.day === ref.day) tag = ' <span class="ref-tag">← référence</span>';
      else if (x.day === day) tag = ' <span class="ref-day">(fichier de ce jour)</span>';
      return `<li>${ST.showDate(x.day)} — ${x.n} articles${tag}</li>`;
    }).join('');
    box.innerHTML = `<b>📂 Fichiers en mémoire</b><ul>${rows}</ul>` +
      (ref ? `Un fichier du <b>${ST.showDate(day)}</b> sera comparé à celui du <b>${ST.showDate(ref.day)}</b>.`
           : `Aucun fichier plus ancien que le ${ST.showDate(day)} : ce serait le point 0 (toutes les affiches).`);
  }

  function stockUi() {
    const p = state.pending;
    const nStock = state.tags.filter(t => t.src === 'stock').length;
    $('#stCreate').hidden = !p;
    if (p) $('#stCreate').textContent = `🖨 Créer les affiches (${p.jobs.length})`;
    $('#stClear').disabled = !state.tags.length && !state.info;
    $('#stGo').hidden = !(nStock || state.info);
    $('#stUndo').hidden = !p;
    const m = $('#stMsg');
    if (!p) { if (!m.dataset.keep) m.innerHTML = ''; return; }
    const nStd = p.jobs.filter(j => j.type === 'std').length, nBp = p.jobs.length - nStd;
    const byFmt = {};
    p.jobs.forEach(j => { byFmt[j.fmt] = (byFmt[j.fmt] || 0) + 1; });
    const li = [
      `<b>Fichier du ${ST.showDate(p.day)}</b> : ${p.items} articles` + (p.point0 ? ' — <b>point 0</b> (aucun fichier plus ancien : toutes les affiches)' : ` — comparé au fichier du ${ST.showDate(p.refDay)}`),
      `<b>${p.jobs.length} affiche(s) à faire</b> : ${nStd} standard, ${nBp} bon plan` + (p.jobs.length ? ' (' + Object.entries(byFmt).map(([k, v]) => v + ' ' + F_NAME[k]).join(', ') + ')' : ''),
      `${p.ended.length} fin(s) de promo (dernière page du PDF)`
    ];
    { const nl = p.apart.filter(e => e.livre).length, na = p.apart.length - nl;
      if (na) li.push(`${na} iPad / Mac à faire à part (dernière page)`);
      if (nl) li.push(`${nl} livre(s) sans affiche, listés à la fin`); }
    if (p.demo) li.push(`${p.demo} article(s) de démo ignoré(s)`);
    if (p.carried) li.push(`${p.carried} changement(s) d'un import précédent pas encore créé gardé(s) (toujours valables aujourd'hui)`);
    if (p.back) li.push(`${p.back} article(s) absent(s) du fichier du ${ST.showDate(p.refDay)} (stock 0 ?) comparé(s) à leur dernier prix connu`);
    { const mf = Object.entries(p.missFam || {});
      if (mf.length) li.push(`⚠ Famille(s) absente(s) du fichier du ${ST.showDate(p.refDay)} : ${mf.map(([f, n]) => f + ' (' + n + ' art.)').join(', ')} — pas d'affiche, rien à comparer. Elles seront comparées normalement demain.`); }
    if (p.ignored) li.push(`${p.ignored} ignoré(s) : stock 0 ou négatif, ou prix 0`);
    if (!p.saved) li.push('⚠ Mémoire pleine : le fichier n\'a pas pu être gardé');
    li.push(nStock ? `✅ ${nStock} affiche(s) créée(s)` : 'Pas encore d\'affiches : touche « Créer les affiches ».');
    m.className = 'msg';
    m.innerHTML = '<ul class="st-sum">' + li.map(x => `<li>${x}</li>`).join('') + '</ul>';
  }

  async function onStockFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const btn = $('#stBtn'), msg = $('#stMsg');
    const fromName = ST.dayFromName(file.name);
    if (fromName) $('#stDay').value = fromName;
    const day = $('#stDay').value || ST.today();
    btn.classList.add('busy');
    msg.className = 'msg';
    msg.textContent = 'Lecture du fichier…';
    try {
      const res = await ST.importFile(file, day);
      /* Plusieurs jours importés d'affilée sans « Créer les affiches » : on garde les changements
         des jours précédents qui sont toujours valables (même prix aujourd'hui), pour ne rien perdre.
         Même jour réimporté : on ne garde que ce qui venait déjà des jours précédents. */
      const prev = state.pending;
      let carried = 0;
      /* fichier plus ancien que le plus récent en mémoire : il sert seulement de référence */
      const newer = ST.info().map(x => x.day).filter(d => d > res.day).sort().pop();
      if (newer) {
        msg.className = 'msg err';
        msg.innerHTML = `⚠ Le fichier du ${ST.showDate(res.day)} est plus ancien que celui du ${ST.showDate(newer)} déjà en mémoire : il est gardé comme référence, sans affiches. <b>Réimporte maintenant le fichier du ${ST.showDate(newer)}</b> pour avoir les bonnes affiches (toujours du plus ancien au plus récent).`;
        stockRef();
        return;
      }
      /* un « point 0 » (premier fichier, toutes les affiches) n'est jamais reporté sur le jour suivant */
      const keepPrev = prev && prev.created === false && !prev.point0 && prev.day <= res.day && Array.isArray(prev.jobs);
      if (keepPrev) {
        const same = prev.day === res.day;
        const now = new Map((res.list || []).map(it => [String(it.sku), it]));
        const have = new Set(res.jobs.map(j => String(j.sku) + '|' + j.type));
        prev.jobs.forEach(j => {
          if (same && !j.carriedFrom) return;
          const it = now.get(String(j.sku));
          if (!it || !(it.stock >= 1) || have.has(String(j.sku) + '|' + j.type)) return;
          const promo = it.promo > 0 && it.promo < it.base ? it.promo : 0;
          const ok = j.type === 'std' ? P.parse(j.newPrice) === it.base : promo > 0 && P.parse(j.newPrice) === promo && P.parse(j.oldPrice || it.base) === it.base;
          if (!ok) return;
          const from = j.carriedFrom || prev.day;
          res.jobs.push({ ...j, carriedFrom: from, why: String(j.why || '').replace(/ · changé le .*$/, '') + ' · changé le ' + ST.showDate(from) });
          have.add(String(j.sku) + '|' + j.type);
          carried++;
        });
        const ap = new Set((res.apart || []).map(a => String(a.sku)));
        (prev.apart || []).forEach(a => {
          if ((same && !a.carriedFrom) || ap.has(String(a.sku)) || !now.has(String(a.sku))) return;
          res.apart.push({ ...a, carriedFrom: a.carriedFrom || prev.day }); ap.add(String(a.sku));
        });
        const en = new Set((res.ended || []).map(e => String(e.sku)));
        (prev.ended || []).forEach(e => {
          const it = now.get(String(e.sku));
          if ((same && !e.carriedFrom) || en.has(String(e.sku)) || !it || it.promo > 0) return;
          res.ended.push({ ...e, carriedFrom: e.carriedFrom || prev.day }); en.add(String(e.sku));
        });
      }
      state.pending = { day: res.day, jobs: res.jobs, ended: res.ended, apart: res.apart, items: res.items,
        point0: res.point0, refDay: res.refDay, demo: res.demo, back: res.back, missFam: res.missFam, ignored: res.ignored, saved: res.saved, carried, carriedDay: carried ? prev.day : '', prev: keepPrev ? { ...prev, prev: prev.prev ? { ...prev.prev, prev: null } : null } : null, created: false, at: today() };
      save();
      stockRef();
      stockUi();
    } catch (err) { msg.className = 'msg err'; msg.textContent = 'Erreur : ' + (err && err.message ? err.message : err); }
    finally { btn.classList.remove('busy'); }
  }

  function createFromPending() {
    const p = state.pending;
    if (!p) return;
    state.tags = state.tags.filter(t => t.src !== 'stock');
    p.jobs.forEach(j => state.tags.push(normalize({ ...j, src: 'stock', copies: 1 })));
    state.info = { day: p.day, ended: p.ended, apart: p.apart, at: today() };
    p.created = true;
    p.prev = null;
    save();
    renderAll();
    stockUi();
  }

  /* Vide les affiches (et le PDF) ; les fichiers de prix restent en mémoire */
  function clearTags() {
    state.tags = [];
    state.info = null;
    save();
    renderAll();
    stockUi();
  }

  function initStock() {
    $('#stDay').value = ST.today();
    $('#stDay').addEventListener('change', stockRef);
    stockRef();
    stockUi();
    $('#stFile').addEventListener('change', onStockFile);
    $('#stCreate').addEventListener('click', createFromPending);
    $('#stClear').addEventListener('click', () => askWipe('affiches'));
    $('#stGo').addEventListener('click', () => { setTab('preview'); window.scrollTo(0, 0); });
    $('#stUndo').addEventListener('click', () => {
      const p = state.pending;
      if (!p) return;
      ST.undoDay(p.day);
      /* revient à l'import précédent s'il n'avait pas encore été créé */
      let back = p.prev;
      while (back && back.day === p.day) back = back.prev;
      state.pending = back || null;
      save(); stockRef(); stockUi();
      $('#stMsg').textContent = `Import du ${ST.showDate(p.day)} annulé : ce fichier est retiré de la mémoire.`;
    });
  }

  /* ---------- Menu caché « ⋯ » : effacements, chacun confirmé par une 2e fenêtre ---------- */
  const WIPES = {
    affiches: {
      t: 'Vider les affiches',
      s: 'Vide la liste des affiches et le PDF.',
      d: `<p>Supprime <b>toutes les affiches</b> de la liste (et donc de l'aperçu et du PDF), y compris celles faites à la main.</p>
          <ul><li>Les fichiers de prix restent en mémoire : la comparaison n'est pas touchée.</li>
          <li>Tu peux les recréer avec « Créer les affiches ».</li></ul>`,
      run: clearTags
    },
    zero: {
      t: 'Repartir de zéro (point 0)',
      s: 'Oublie les fichiers de stock précédents.',
      d: `<p>L'appli <b>oublie tous les fichiers de stock</b> gardés pour comparer d'un jour à l'autre.</p>
          <ul><li>Le prochain fichier importé sera le <b>point 0</b> : l'appli refera les affiches de <b>tous les articles</b> du fichier (souvent des centaines).</li>
          <li>Les affiches déjà dans la liste ne sont pas touchées.</li>
          <li>À faire seulement si la comparaison est faussée (ex. fichier incomplet importé par erreur).</li></ul>`,
      run: () => { PH.stock.reset(); state.pending = null; save(); stockRef(); stockUi(); }
    }
  };
  function modal(html) {
    $('#modalBody').innerHTML = html;
    $('#modal').hidden = false;
  }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
  function openMenu() {
    modal(`<h3>Options</h3>
      <p>Effacer des données (une confirmation est demandée ensuite) :</p>
      ${Object.entries(WIPES).map(([k, w]) => `<button type="button" class="m-item" data-wipe="${k}">🗑 ${w.t}<small>${w.s}</small></button>`).join('')}
      <div class="m-actions"><button type="button" class="ghost" data-close>Fermer</button></div>`);
  }
  function askWipe(k) {
    const w = WIPES[k];
    modal(`<h3>⚠ ${w.t} ?</h3>${w.d}<p><b>Impossible d'annuler.</b></p>
      <div class="m-actions"><button type="button" class="ghost" data-close>Annuler</button>
      <button type="button" class="m-danger" data-confirm="${k}">Oui, effacer</button></div>`);
  }
  function onModalClick(e) {
    if (e.target.id === 'modal' || e.target.closest('[data-close]')) return closeModal();
    const w = e.target.closest('[data-wipe]');
    if (w) return askWipe(w.dataset.wipe);
    const c = e.target.closest('[data-confirm]');
    if (c) {
      WIPES[c.dataset.confirm].run();
      modal(`<h3>✅ C'est fait</h3><p>${WIPES[c.dataset.confirm].t} : effectué.</p>
        <div class="m-actions"><button type="button" class="ghost" data-close>OK</button></div>`);
    }
  }

  /* ---------- Affiche ponctuelle : photo → SKU → fichier de prix ---------- */
  function fillFromSku(sku, quiet) {
    const f = form();
    const it = PH.stock.lookup(sku || f.sku.value);
    const msg = $('#ocrMsg');
    if (!it) { if (!quiet) { msg.className = 'msg err'; msg.textContent = 'SKU introuvable dans tes fichiers de prix : remplis à la main.'; } return false; }
    f.sku.value = it.sku;
    f.name.value = it.name || f.name.value;
    f.ean.value = it.ean || '';
    const fmt = PH.stock.formatOf({ sku: it.sku, name: it.name || '' });
    const promo = it.promo > 0 && (!it.fin || it.fin > today());
    /* garde le type choisi (Soldes, Noël, BF) ; sinon prix normal ou bon plan selon le fichier */
    const th0 = $('#themeSel').value;
    const th = th0 === 'std' || th0 === 'bp' ? (promo ? 'bp' : 'std') : th0;
    const fk = fmt.fmt !== 'apart' ? fmt.fmt + ':' + (fmt.kind || '') : f.fmtk.value;
    setTheme(th, fk);
    if (f.fmtk.selectedIndex < 0 || f.fmtk.value !== fk) setTheme(th, fmt.fmt + ':');
    if (promo) {
      f.oldPrice.value = it.base; f.newPrice.value = it.promo;
    } else {
      f.newPrice.value = it.base; f.oldPrice.value = '';
    }
    f.noAdh.checked = !PH.stock.adhOf({ sku: it.sku, name: it.name || '', base: it.base, fam: it.fam });
    syncPriceMenus();
    updateFmt();
    msg.className = 'msg';
    msg.textContent = `✅ Rempli avec le fichier du ${PH.stock.showDate(it.day)} : ${it.name} — ${P.fmt(it.base)}` + (promo ? ` (promo ${P.fmt(it.promo)})` : '') + '. Vérifie le prix avant d\'imprimer.';
    return true;
  }

  /* Lecture de la photo (Tesseract, téléchargé à la 1re utilisation : il faut internet) */
  let ocrWorker = null;
  async function onOcrFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const msg = $('#ocrMsg'), btn = $('#ocrBtn');
    btn.classList.add('busy');
    msg.className = 'msg';
    msg.textContent = 'Lecture de la photo… (la 1re fois, l\'outil de lecture se télécharge : il faut internet)';
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
      const big = Math.max(img.naturalWidth, img.naturalHeight);
      const mk = (maxPx, filter) => {
        const k = Math.min(maxPx / big, 2);
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const x = c.getContext('2d');
        x.filter = filter;
        x.drawImage(img, 0, 0, c.width, c.height);
        return c;
      };
      await PH.libs.ensure('tesseract');
      if (!ocrWorker) ocrWorker = await window.Tesseract.createWorker('fra');
      /* 1er passage : tout le texte (nom, prix) */
      let c = mk(2600, 'grayscale(1) contrast(1.4)');
      await ocrWorker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
      const { data } = await ocrWorker.recognize(c);
      c.width = 0; c.height = 0;
      /* 2e passage : chiffres seulement, image plus grande (le SKU est écrit tout petit) */
      let digits = '';
      try {
        c = mk(4000, 'grayscale(1) contrast(1.8)');
        await ocrWorker.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '11' });
        const r2 = await ocrWorker.recognize(c);
        digits = String(r2.data.text || '');
      } catch (e2) { /* mémoire : on se contente du 1er passage */ }
      finally {
        c.width = 0; c.height = 0;
        await ocrWorker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
      }
      URL.revokeObjectURL(img.src);
      const text = String(data.text || '');
      const flat = text.replace(/[ \t]+/g, ' ');
      /* SKU : 8 chiffres commençant par 1 ; O→0, l/I/|→1 dans les suites de chiffres */
      const fixDigits = str => str.replace(/[0-9OoIl|]{6,}/g, m => /\d{4}/.test(m) ? m.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1') : m);
      const cand = [];
      [digits, fixDigits(flat)].forEach(src => {
        const joined = src.replace(/(\d) (?=\d)/g, '$1');
        (joined.match(/\d{8,}/g) || []).forEach(tok => {
          if (tok.length === 8) cand.push(tok);
          else if (tok.length !== 13) for (let i = 0; i + 8 <= tok.length; i++) cand.push(tok.slice(i, i + 8));
        });
      });
      const skus = [...new Set(cand.filter(v => /^1\d{7}$/.test(v)))];
      const f = form();
      for (const s of skus) if (fillFromSku(s, true)) return;
      /* SKU absent des fichiers : on remplit ce qu'on peut lire */
      if (skus[0]) f.sku.value = skus[0];
      const ean = (digits + ' ' + flat).replace(/ /g, '').match(/\d{13}/);
      if (ean) f.ean.value = ean[0];
      /* Nom : la ligne en majuscules la plus grande, hors mentions de l'affiche */
      const SKIP = /BON PLAN|ADH[ÉE]RENT|REMISE|IMM[ÉE]DIAT|SOIT|INDICE|R[ÉE]PARABILIT|PROT[ÉE]GEZ|MASTERCARD|FNAC|OFFERT|VALABLE|CONDITIONS/i;
      const cands = (data.lines || []).map(l => ({ t: String(l.text || '').trim(), h: l.bbox ? l.bbox.y1 - l.bbox.y0 : 0, y: l.bbox ? l.bbox.y0 : 0 }))
        .filter(l => !SKIP.test(l.t) && (l.t.match(/[A-ZÀ-Ý]/g) || []).length >= 4 && (l.t.match(/[A-ZÀ-Ý]/g) || []).length >= (l.t.match(/[a-zà-ÿ]/g) || []).length * 2);
      let nameLine = '';
      if (cands.length) {
        const maxH = Math.max(...cands.map(l => l.h));
        nameLine = cands.filter(l => l.h >= maxH * 0.75).sort((a, b) => a.y - b.y)[0].t;
      } else {
        const lines = text.split('\n').map(l => l.trim()).filter(l => !SKIP.test(l) && /[A-Z]{2,}/.test(l) && (l.match(/[A-Za-zÀ-ÿ]/g) || []).length >= 5);
        nameLine = lines[0] || '';
      }
      if (nameLine && !f.name.value) f.name.value = nameLine.toUpperCase().replace(/[^A-Z0-9À-Ÿ' .\-\/+&]/g, '').replace(/\s+/g, ' ').trim();
      const prices = (flat.match(/\b\d{1,4}(?:[.,]\d{2}|\.-)/g) || []).map(v => P.parse(v.replace('.-', ''))).filter(v => v > 0);
      if (prices.length && !f.newPrice.value) f.newPrice.value = Math.max(...prices);
      updateFmt();
      msg.className = 'msg err';
      msg.textContent = (skus[0] ? `SKU ${skus[0]} lu, mais absent de tes fichiers de prix.` : 'SKU non lu sur la photo.') + ' J\'ai rempli ce que j\'ai pu : vérifie le nom et le prix.';
    } catch (err) {
      msg.className = 'msg err';
      msg.textContent = 'Lecture impossible (' + (err && err.message ? err.message : err) + '). Tape le SKU puis « Remplir avec le fichier de prix ».';
    } finally { btn.classList.remove('busy'); }
  }

  /* PDF d'une seule affiche, sans l'ajouter à la liste */
  async function onSoloPdf() {
    const t = readForm();
    const err = isValid(t);
    if (err) { $('#formMsg').textContent = err; return; }
    $('#formMsg').textContent = '';
    const msg = $('#soloMsg');
    msg.className = 'msg';
    msg.textContent = 'Création du PDF…';
    try {
      const pages = R.paginate([normalize({ ...t, id: 'solo', copies: t.copies || 1 })], null);
      const name = 'PrixHook-' + (t.sku || 'affiche') + '.pdf';
      const res = await X.pdf(pages, false, name, null, 'share');
      msg.textContent = res && res.lots && res.lots.length ? 'PDF prêt.' : '';
    } catch (e) {
      if (e && e.tap && e.lots) {
        msg.innerHTML = 'PDF prêt : <button type="button" class="primary" id="soloShare">📤 Envoyer</button>';
        $('#soloShare').addEventListener('click', () => X.shareLot(e.lots[0]).catch(() => {}));
        return;
      }
      msg.className = 'msg err';
      msg.textContent = 'Erreur : ' + (e && e.message ? e.message : e);
    }
  }

  function initSolo() {
    const sel = form().cat;
    Object.entries(PH.formats.P70_CATS).forEach(([k, v]) => {
      const o = document.createElement('option'); o.value = k; o.textContent = v.n; sel.appendChild(o);
    });
    sel.addEventListener('change', updateFmt);
    $('#ocrFile').addEventListener('change', onOcrFile);
    $('#skuFill').addEventListener('click', () => fillFromSku());
    form().sku.addEventListener('change', () => { if (!form().name.value) fillFromSku(null, true); });
    $('#soloPdf').addEventListener('click', onSoloPdf);
  }

  function init() {
    load();
    $$('#typeSeg button').forEach(b => b.addEventListener('click', () => setType(b.dataset.type)));
    $('#themeSel').addEventListener('change', () => setTheme($('#themeSel').value));
    $('#priceSel').addEventListener('change', () => {
      const v = $('#priceSel').value, f = form();
      if (v === 'promo') { setTheme($('#promoSel').value || 'bp'); return; }
      f.noAdh.checked = v === 'fnac';
      setTheme('std');
    });
    $('#promoSel').addEventListener('change', () => setTheme($('#promoSel').value));
    setTheme('std');
    /* Police Fnac (Gilroy) : fichier PrixHook-polices.txt importé une fois sur chaque téléphone */
    const fontState = () => {
      const st = PH.fontpack.status();
      $('#fontPackMsg').textContent = st
        ? `✅ Police Fnac installée (${st}).`
        : '⚠ Police Fnac pas encore installée : les prix sont dessinés avec une police de remplacement (plus épaisse). Importe le fichier PrixHook-polices.txt.';
      $('#fontWarn').hidden = !!st;
    };
    fontState();
    $('#fontPackFile').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        await PH.fontpack.install(await f.text());
        fontState();
        renderPreview();
      } catch (err) { $('#fontPackMsg').textContent = 'Erreur : ' + err.message; }
    });
    $('#ver').textContent = 'v' + VERSION;
    checkUpdate();
    $$('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
    form().addEventListener('submit', onSubmit);
    form().addEventListener('input', updateCalc);
    $('#cancelEdit').addEventListener('click', resetForm);
    $('#list').addEventListener('click', onListClick);
    $('#clearAll').addEventListener('click', onClearAll);
    $('#pdfBtn').addEventListener('click', () => onPdf('share'));
    $('#saveBtn').addEventListener('click', () => onPdf('save'));
    $('#printBtn').addEventListener('click', () => X.print(R.paginate(themed(state.tags), state.info), state.settings.cut));
    form().fmtk.addEventListener('change', updateFmt);
    form().name.addEventListener('change', updateFmt);
    form().labels.addEventListener('change', updateFmt);
    initStock();
    initSolo();
    X.cleanCache();
    $('#menuBtn').addEventListener('click', openMenu);
    $('#modal').addEventListener('click', onModalClick);
    if (X.isNative()) $('#printBtn').hidden = true;
    const promoChip = () => {
      const th = state.settings.promo || 'bp', c = $('#promoChip');
      if (!c) return;
      c.hidden = th === 'bp';
      c.textContent = 'Bons plans en : ' + ({ sol: 'Soldes', noel: 'Noël', bf: 'Black Friday' }[th] || '');
    };
    $('#setPromo').value = state.settings.promo || 'bp';
    promoChip();
    $('#setPromo').addEventListener('change', () => {
      state.settings.promo = $('#setPromo').value;
      save();
      promoChip();
      renderAll();
    });
    $('#setCut').checked = state.settings.cut;
    $('#setCut').addEventListener('change', () => {
      state.settings.cut = $('#setCut').checked;
      save();
      renderPreview();
    });
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
  /* Mise à jour de l'appli Android : compare avec la dernière version publiée sur GitHub */
  function newer(a, b) {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
    return false;
  }
  async function checkUpdate() {
    try {
      const native = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
      if (!native || !navigator.onLine) return;
      const r = await fetch('https://api.github.com/repos/Leico118/PrixHook/releases/latest', { cache: 'no-store' });
      if (!r.ok) return;
      const rel = await r.json();
      const v = String(rel.tag_name || '').replace(/^v/, '');
      const apk = (rel.assets || []).find(x => /\.apk$/i.test(x.name));
      if (!v || !apk || !newer(v, VERSION)) return;
      $('#updTxt').textContent = 'Nouvelle version ' + v + ' disponible';
      $('#updBtn').onclick = () => { location.href = apk.browser_download_url; };
      $('#updBar').hidden = false;
    } catch (e) { /* hors ligne : rien */ }
  }

})();
