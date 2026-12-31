/* PrixHook — police Fnac (Gilroy) : glyphes repris des PDF modèles, importés une fois sur chaque appareil
   (fichier PrixHook-polices.txt, gardé hors de GitHub). Enregistrée sous le nom « PHGilroy ». */
window.PH = window.PH || {};

PH.fontpack = (function () {
  const KEY = 'prixhook.fontpack.v1';
  let loaded = [];

  function decode(txt) {
    const m = String(txt || '').trim().match(/^PRIXHOOK-POLICES:([A-Za-z0-9+/=]+)$/);
    if (!m) throw new Error('ce fichier n\'est pas PrixHook-polices.txt');
    const pack = JSON.parse(atob(m[1]));
    if (!pack || !Array.isArray(pack.faces) || !pack.faces.length) throw new Error('fichier de police vide');
    return pack;
  }

  const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

  let raw = [];   /* { w, r, bytes } : pour mettre le texte en vectoriel dans le PDF */
  async function register(pack) {
    loaded.forEach(f => { try { document.fonts.delete(f); } catch (e) { /* ignoré */ } });
    loaded = [];
    raw = [];
    for (const f of pack.faces) {
      const b = bytes(f.b);
      raw.push({ w: f.w, r: f.r, bytes: b });
      const face = new FontFace('PHGilroy', b.slice().buffer, { weight: String(f.w), unicodeRange: f.r });
      await face.load();
      document.fonts.add(face);
      loaded.push(face);
    }
  }

  let ready = (async () => {
    try {
      const txt = localStorage.getItem(KEY);
      if (txt) await register(decode(txt));
    } catch (e) { loaded = []; }
  })();

  async function install(txt) {
    const pack = decode(txt);
    await register(pack);
    try { localStorage.setItem(KEY, String(txt).trim()); } catch (e) { throw new Error('mémoire pleine'); }
    ready = Promise.resolve();
    if (PH.pdfw) PH.pdfw.reset();
  }

  function status() {
    if (!loaded.length) return '';
    const w = [...new Set(loaded.map(f => f.weight))].map(x => ({ 400: 'Regular', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Heavy' }[x] || x));
    return 'Gilroy ' + w.join(', ');
  }

  return { install, status, ready: () => ready, faces: () => raw };
})();
