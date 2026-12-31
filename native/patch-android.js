/* PrixHook — réglages Android appliqués automatiquement après « npx cap sync »
   (lancé par Capacitor grâce au script « capacitor:sync:after » de package.json) :
   - signature toujours avec la même clé (native/debug.keystore) → mises à jour par-dessus
   - numéro de version Android calculé depuis package.json (0.7.6 → 706) → Android voit une version plus récente */
const fs = require('fs');
const path = require('path');

const gradle = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
if (!fs.existsSync(gradle)) { console.log('patch-android : pas de projet Android'); process.exit(0); }
let s = fs.readFileSync(gradle, 'utf8');

const version = require(path.join(__dirname, '..', 'package.json')).version;
const [a, b, c] = version.split('.').map(n => parseInt(n, 10) || 0);
const code = a * 10000 + b * 100 + c;
s = s.replace(/versionCode\s+\d+/, `versionCode ${code}`).replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);

if (!s.includes('// PrixHook signature fixe')) {
  const ks = path.join(__dirname, 'debug.keystore').replace(/\\/g, '/');
  s += `
// PrixHook signature fixe
android {
    signingConfigs {
        debug {
            storeFile file("${ks}")
            storePassword "android"
            keyAlias "androiddebugkey"
            keyPassword "android"
        }
    }
}
`;
}
fs.writeFileSync(gradle, s);
console.log(`patch-android : version ${version} (code ${code}), signature fixe`);

/* Polices Gilroy déposées à la racine du dépôt (y compris SemiBold, ignorée par l'ancien build.yml)
   → copiées directement dans l'appli Android */
try {
  const root = path.join(__dirname, '..');
  const dest = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'public', 'fonts');
  fs.mkdirSync(dest, { recursive: true });
  fs.readdirSync(root).forEach(f => {
    const l = f.toLowerCase();
    const m = l.match(/\.(ttf|otf)$/);
    if (!m) return;
    let w = null;
    if (/semi.?bold/.test(l)) w = 'semibold';
    else if (/extra.?bold/.test(l)) w = null;
    else if (/heavy/.test(l)) w = 'heavy';
    else if (/bold/.test(l)) w = 'bold';
    else if (/regular|book/.test(l)) w = 'regular';
    if (!w) return;
    fs.copyFileSync(path.join(root, f), path.join(dest, `gilroy-${w}.${m[1]}`));
    console.log(`patch-android : police ${f} -> gilroy-${w}.${m[1]}`);
  });
} catch (e) { console.log('patch-android : polices non copiées (' + e.message + ')'); }
