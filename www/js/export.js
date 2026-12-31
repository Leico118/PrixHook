/* PrixHook — export PDF A4 (fond à 300 dpi + texte vectoriel, sans bibliothèque), impression, partage sur Android */
window.PH = window.PH || {};

PH.exporter = (function () {
  const DPI300 = 300 / 25.4;

  function isNative() {
    const c = window.Capacitor;
    return !!(c && c.isNativePlatform && c.isNativePlatform());
  }

  /* Résolution du PDF : 250 dpi (net à l'impression) ; découpé en parties de 14 Mo max
     pour ne pas saturer la mémoire du téléphone et passer par mail (limite ~20 Mo par mail). */
  const DPI_PDF = 300 / 25.4;   /* fond à 300 dpi ; le texte est vectoriel */
  const LOT_MAX = 14 * 1024 * 1024;        /* partager (mail) */
  const LOT_MAX_SAVE = 14 * 1024 * 1024;   /* même taille pour enregistrer (moins de mémoire) */

  function lotName(filename, i, n) {
    return n > 1 ? filename.replace(/\.pdf$/i, '') + `-partie-${i}-sur-${n}.pdf` : filename;
  }

  /* Écrit une partie terminée (fichier temporaire sur Android, objet File sur iPhone/navigateur) */
  async function blobB64(blob) {
    const u = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
    return btoa(s);
  }
  async function storeLot(doc, name, save) {
    const blob = doc.output();
    if (isNative()) {
      const { Filesystem } = window.Capacitor.Plugins;
      const b64 = await blobB64(blob);
      if (save) {
        try {
          await Filesystem.writeFile({ path: 'PrixHook/' + name, data: b64, directory: 'DOCUMENTS', recursive: true });
          return { name, where: 'Documents/PrixHook' };
        } catch (e) {
          try {
            await Filesystem.writeFile({ path: 'Download/' + name, data: b64, directory: 'EXTERNAL_STORAGE', recursive: true });
            return { name, where: 'Téléchargements' };
          } catch (e2) { /* sinon : fichier temporaire, partagé ensuite */ }
        }
      }
      const res = await Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
      return { name, uri: res.uri };
    }
    return { name, file: new File([blob], name, { type: 'application/pdf' }), blob };
  }

  /* Partage d'une partie (Android : feuille de partage ; iPhone : idem, sinon téléchargement) */
  async function shareLot(lot) {
    if (lot.uri) {
      await window.Capacitor.Plugins.Share.share({ title: lot.name, url: lot.uri, dialogTitle: 'Envoyer le PDF' });
      return;
    }
    if (lot.file && navigator.canShare && navigator.canShare({ files: [lot.file] })) {
      try { await navigator.share({ files: [lot.file], title: lot.name }); return; }
      catch (e) {
        if (e && e.name === 'AbortError') return;
        if (e && e.name === 'NotAllowedError') throw e;   /* iPhone : il faut un nouvel appui */
      }
    }
    if (lot.blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(lot.blob);
      a.download = lot.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
  }

  /* Génère le PDF (en une ou plusieurs parties). Renvoie { lots, saved } */
  async function pdf(pages, cut, filename, onProgress, mode) {
    await PH.render.fontsReady();
    await PH.pdfw.loadFonts();
    const vector = await PH.pdfw.prepareImages();
    const save = mode === 'save';
    /* nombre de parties inconnu d'avance : on nomme à la fin ; on garde les docs d'une seule partie à la fois */
    const lots = [];
    const total = pages.length;
    let cur = null;
    let n = 0;
    const flush = async () => {
      if (!cur) return;
      n++;
      const tmpName = n === 1 ? filename : filename.replace(/\.pdf$/i, '') + `-partie-${n}.pdf`;
      const st = await storeLot(cur.doc, tmpName, save);
      lots.push({ ...st, from: cur.from, to: cur.to, bytes: cur.bytes });
      cur.doc = null;
      cur = null;
    };
    for (let i = 0; i < total; i++) {
      if (onProgress) onProgress(i + 1, total);
      /* pages Fnac : tout en vectoriel (images des modèles intégrées telles quelles, texte net) ;
         Black Friday : image de la page */
      if (vector && pages[i].family !== 'bf') {
        const vp = PH.pdfw.vectorPage();
        PH.render.drawPageOn(vp.ctx, pages[i], cut);
        const v = await vp.finish();
        if (!cur) cur = { doc: PH.pdfw.create(), from: i + 1, to: i + 1, bytes: 0 };
        cur.doc.addVector(v);
        cur.bytes = cur.doc.bytes;
      } else {
        const c = PH.render.drawPage(pages[i], DPI_PDF, cut);
        const url = c.toDataURL('image/jpeg', 0.92);
        const w = c.width, h = c.height;
        c.width = 0; c.height = 0;
        const bytes = url.length * 0.75;
        if (cur && cur.bytes + bytes > (save ? LOT_MAX_SAVE : LOT_MAX)) await flush();
        if (!cur) cur = { doc: PH.pdfw.create(), from: i + 1, to: i + 1, bytes: 0 };
        cur.doc.addPage(url, w, h, []);
        cur.bytes = cur.doc.bytes;
      }
      cur.to = i + 1;
      if (cur.bytes > (save ? LOT_MAX_SAVE : LOT_MAX)) await flush();
      await new Promise(r => setTimeout(r, 0));
    }
    await flush();

    if (lots.length > 1) lots.forEach((l, i) => { l.label = `Partie ${i + 1}/${lots.length}`; });

    if (save) return { lots, saved: true };
    if (lots.length === 1) {
      try { await shareLot(lots[0]); }
      catch (e) {
        if (e && e.name === 'NotAllowedError') { const x = new Error('TAP'); x.tap = true; x.lots = lots; throw x; }
        throw e;
      }
    }
    return { lots, saved: false };
  }

  async function print(pages, cut) {
    await PH.render.fontsReady();
    const area = document.getElementById('printArea');
    area.innerHTML = '';
    pages.forEach(hooks => {
      const img = new Image();
      img.className = 'print-page';
      img.src = PH.render.drawPage(hooks, (pages.length > 40 ? 200 : 300) / 25.4, cut).toDataURL('image/jpeg', 0.88);
      area.appendChild(img);
    });
    setTimeout(() => window.print(), 300);
  }

  /* Au démarrage (Android) : efface les PDF temporaires des jours précédents */
  async function cleanCache() {
    if (!isNative()) return;
    try {
      const { Filesystem } = window.Capacitor.Plugins;
      const r = await Filesystem.readdir({ path: '', directory: 'CACHE' });
      const today = new Date().toISOString().slice(0, 10);
      for (const f of r.files || []) {
        const name = typeof f === 'string' ? f : f.name;
        if (!/\.pdf$/i.test(name)) continue;
        const mtime = typeof f === 'object' && f.mtime ? new Date(+f.mtime).toISOString().slice(0, 10) : '';
        if (mtime === today) continue;
        await Filesystem.deleteFile({ path: name, directory: 'CACHE' }).catch(() => {});
      }
    } catch (e) { /* rien à nettoyer */ }
  }

  return { pdf, print, isNative, shareLot, cleanCache };
})();
