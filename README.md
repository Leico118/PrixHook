# PrixHook

Générateur de balises de prix « hook » A4 (2 colonnes × 6 = 12 balises par page), export PDF.

Modèles :
- **Standard** (90 × 40 mm) : prix + prix adhérent −5 % (arrondi aux 5 centimes) — copie du modèle Fnac
- **Bon plan** (90 × 40 mm) : prix barré, prix bon plan, « soit −xx.- » — copie du modèle Fnac
- **Black Friday** (94 × 43 mm)

Photo de la liste ToolInABox (Price Changes) : lecture du texte sur le téléphone (ML Kit, hors-ligne),
lignes du jour + en stock cochées, Retail Price Change → Standard, Green Price → Bon plan.

Police des modèles Fnac : Gilroy (payante). Pour l'utiliser, dépose à la racine du dépôt
Gilroy-Regular, Gilroy-Bold et Gilroy-Heavy (.ttf ou .otf) : la compilation les intègre.
Sans ces fichiers, Outfit (gratuite, très proche) est utilisée.

Compilation : dépose PrixHook-x.y.z.zip à la racine, GitHub Actions décompresse le plus récent.

```
PrixHook/
├── .github/workflows/build.yml   # compilation APK (GitHub Actions + Capacitor)
├── native/                       # lecture de photo ML Kit (Android)
├── capacitor.config.json
├── package.json                  # version = nom du fichier APK
└── www/
    ├── index.html
    ├── css/app.css               # interface
    ├── css/tags.css              # balises + page A4
    └── js/
        ├── libs.js               # chargement des bibliothèques (PDF, OCR)
        ├── pricing.js            # remise % auto
        ├── parser.js             # lecture d'une affiche (nom, prix, remise, SKU, validité)
        ├── importer.js           # import PDF (1 page = 1 hook) et photos (OCR)
        ├── listparse.js          # lecture de la liste ToolInABox (lignes, dates, stock)
        ├── liste.js              # photo de la liste → hooks du jour
        ├── render.js             # hooks Black Friday + grille A4
        ├── export.js             # PDF (html2canvas + jsPDF), impression, partage Android
        └── app.js                # saisie, liste, import JSON, réglages, aperçu
```

Format d'import JSON :
```json
[{"name":"JBL Tune 735BT Noir 76h d'autonomie","sku":"15677945","oldPrice":79.95,"newPrice":49.95,"validity":"Offre valable du 20.11 au 31.12.2026","copies":1}]
```
