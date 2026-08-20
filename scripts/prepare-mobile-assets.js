const fs = require('node:fs');
const path = require('node:path');

const projectDir = path.resolve(__dirname, '..');
const vendorDir = path.join(projectDir, 'public', 'vendor', 'capacitor');

const assets = [
  ['@capacitor/core/dist/capacitor.js', 'capacitor.js'],
  ['@capacitor/preferences/dist/plugin.js', 'preferences.js'],
  ['@capacitor/app/dist/plugin.js', 'app.js'],
  ['@capacitor/haptics/dist/plugin.js', 'haptics.js'],
  ['@capacitor/status-bar/dist/plugin.js', 'status-bar.js'],
  ['@capacitor/splash-screen/dist/plugin.js', 'splash-screen.js'],
];

fs.mkdirSync(vendorDir, { recursive: true });
for (const [packageFile, outputName] of assets) {
  const inputPath = require.resolve(packageFile, { paths: [projectDir] });
  fs.copyFileSync(inputPath, path.join(vendorDir, outputName));
}

console.log(`Prepared ${assets.length} Capacitor browser assets in ${vendorDir}`);
