/**
 * setup-android.js
 *
 * After running `npm install && npx cap add android`, run this script to
 * configure the Android project for live-server mode.
 *
 * In live-server mode the Android WebView loads the app from your Node.js
 * server (so Socket.IO, API calls etc. all work).  For production you'd
 * host the server somewhere (e.g. a VPS or Render.com) and set SERVER_URL
 * to that public URL.
 *
 * Usage:
 *   node setup-android.js                           # defaults to http://10.0.2.2:3000 (Android emulator → host machine)
 *   node setup-android.js https://maktab.example.com   # production URL
 */

const fs   = require('fs');
const path = require('path');

const serverUrl = process.argv[2] || 'http://10.0.2.2:3000';

// --- 1. Update capacitor.config.json with the server URL ---
const configPath = path.join(__dirname, 'capacitor.config.json');
const config     = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

config.server = config.server || {};
config.server.url = serverUrl;
config.server.cleartext = serverUrl.startsWith('http://');

fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
console.log(`✅  capacitor.config.json → server.url = "${serverUrl}"`);

// --- 2. Ensure AndroidManifest allows cleartext (HTTP) if needed ---
const manifestPath = path.join(
  __dirname, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'
);

if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf-8');

  // Add INTERNET permission if missing
  if (!manifest.includes('android.permission.INTERNET')) {
    manifest = manifest.replace(
      '<application',
      '<uses-permission android:name="android.permission.INTERNET" />\n    <application'
    );
  }

  // Add RECORD_AUDIO permission (for admin broadcast from phone)
  if (!manifest.includes('android.permission.RECORD_AUDIO')) {
    manifest = manifest.replace(
      '<application',
      '<uses-permission android:name="android.permission.RECORD_AUDIO" />\n    <application'
    );
  }

  // Allow cleartext traffic for HTTP dev server
  if (serverUrl.startsWith('http://') && !manifest.includes('usesCleartextTraffic')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:usesCleartextTraffic="true"'
    );
  }

  fs.writeFileSync(manifestPath, manifest);
  console.log('✅  AndroidManifest.xml updated (permissions + cleartext)');
} else {
  console.log('⚠️  AndroidManifest.xml not found — run  npx cap add android  first');
}

// --- 3. Summary ---
console.log(`
╔═══════════════════════════════════════════════════╗
║          🕌  Maktab Android Setup Done            ║
╠═══════════════════════════════════════════════════╣
║                                                   ║
║  Server URL: ${serverUrl.padEnd(35)}║
║                                                   ║
║  Next steps:                                      ║
║    1. Start server:     npm start                 ║
║    2. Sync Android:     npm run android:sync      ║
║    3. Open in Studio:   npm run android:open      ║
║       — OR —                                      ║
║       Run on device:    npm run android:run       ║
║                                                   ║
╚═══════════════════════════════════════════════════╝
`);
