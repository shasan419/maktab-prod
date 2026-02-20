/**
 * generate-icons.js
 * Run once with Node to generate all PWA / Android icon sizes from SVG.
 *
 * Usage:  node generate-icons.js
 *
 * This creates PNG files using an inline SVG rendered to Canvas via sharp.
 * If sharp isn't available it falls back to creating a simple placeholder script.
 */

const fs   = require('fs');
const path = require('path');

const ICON_DIR = path.join(__dirname, 'public', 'icons');
const SIZES    = [72, 96, 128, 144, 152, 192, 384, 512];

// Mosque icon as inline SVG
function makeSvg(size) {
  const pad = Math.round(size * 0.12);
  const s = size - pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#094e2c"/>
      <stop offset="100%" stop-color="#12a35c"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${Math.round(size*0.18)}" fill="url(#bg)"/>
  <g transform="translate(${pad},${pad})">
    <!-- Dome -->
    <ellipse cx="${s/2}" cy="${s*0.38}" rx="${s*0.28}" ry="${s*0.22}" fill="#c9a84c"/>
    <!-- Crescent on top -->
    <g transform="translate(${s/2},${s*0.15})">
      <circle cx="0" cy="0" r="${s*0.06}" fill="#fff"/>
      <circle cx="${s*0.025}" cy="${-s*0.015}" r="${s*0.045}" fill="#094e2c"/>
    </g>
    <!-- Minaret left -->
    <rect x="${s*0.12}" y="${s*0.3}" width="${s*0.08}" height="${s*0.5}" rx="${s*0.02}" fill="#fff" opacity="0.9"/>
    <rect x="${s*0.10}" y="${s*0.25}" width="${s*0.12}" height="${s*0.06}" rx="${s*0.02}" fill="#c9a84c"/>
    <!-- Minaret right -->
    <rect x="${s*0.80}" y="${s*0.3}" width="${s*0.08}" height="${s*0.5}" rx="${s*0.02}" fill="#fff" opacity="0.9"/>
    <rect x="${s*0.78}" y="${s*0.25}" width="${s*0.12}" height="${s*0.06}" rx="${s*0.02}" fill="#c9a84c"/>
    <!-- Main building -->
    <rect x="${s*0.25}" y="${s*0.45}" width="${s*0.50}" height="${s*0.36}" rx="${s*0.02}" fill="#fff" opacity="0.95"/>
    <!-- Door arch -->
    <rect x="${s*0.40}" y="${s*0.55}" width="${s*0.20}" height="${s*0.26}" rx="${s*0.10}" fill="#094e2c" opacity="0.7"/>
    <!-- Base -->
    <rect x="${s*0.08}" y="${s*0.78}" width="${s*0.84}" height="${s*0.06}" rx="${s*0.02}" fill="#c9a84c"/>
    <!-- Text -->
    <text x="${s/2}" y="${s*0.96}" text-anchor="middle" font-family="serif" font-size="${s*0.09}" font-weight="bold" fill="#fff" opacity="0.9">MAKTAB</text>
  </g>
</svg>`;
}

// Ensure output directory
if (!fs.existsSync(ICON_DIR)) fs.mkdirSync(ICON_DIR, { recursive: true });

// Try using sharp for PNG conversion, otherwise save SVGs
let useSharp = false;
try {
  require.resolve('sharp');
  useSharp = true;
} catch {}

async function generate() {
  if (useSharp) {
    const sharp = require('sharp');
    for (const size of SIZES) {
      const svg = makeSvg(size);
      await sharp(Buffer.from(svg))
        .resize(size, size)
        .png()
        .toFile(path.join(ICON_DIR, `icon-${size}.png`));
      console.log(`  ✅ icon-${size}.png`);
    }
  } else {
    // Without sharp: save SVGs, and create a simple HTML to convert them manually
    for (const size of SIZES) {
      const svg = makeSvg(size);
      fs.writeFileSync(path.join(ICON_DIR, `icon-${size}.svg`), svg);
      console.log(`  ✅ icon-${size}.svg (SVG — see below to convert to PNG)`);
    }
    console.log('\n⚠️  "sharp" module not installed. SVG icons were created.');
    console.log('   To generate PNGs run:  npm install sharp && node generate-icons.js');
    console.log('   OR open convert-icons.html in a browser to download PNGs.\n');

    // Create a helper HTML file that converts SVGs to PNGs in the browser
    createConverterHtml();
  }
}

function createConverterHtml() {
  const html = `<!DOCTYPE html>
<html>
<head><title>Icon Converter</title></head>
<body style="font-family:sans-serif;padding:2rem;background:#f5f5f5">
<h1>🕌 Maktab — Icon Converter</h1>
<p>Click each button to download the PNG version. Then place them in <code>public/icons/</code>.</p>
<div id="icons"></div>
<script>
const SIZES = ${JSON.stringify(SIZES)};
const container = document.getElementById('icons');

SIZES.forEach(size => {
  fetch('/icons/icon-' + size + '.svg')
    .then(r => r.text())
    .then(svg => {
      const div = document.createElement('div');
      div.style.margin = '1rem 0';

      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const img = new Image();
      const blob = new Blob([svg], {type:'image/svg+xml'});
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        ctx.drawImage(img, 0, 0, size, size);
        const btn = document.createElement('a');
        btn.href = canvas.toDataURL('image/png');
        btn.download = 'icon-' + size + '.png';
        btn.textContent = '⬇ Download icon-' + size + '.png';
        btn.style.cssText = 'display:inline-block;padding:.5rem 1rem;background:#0d6b3d;color:#fff;border-radius:6px;text-decoration:none;margin-right:.5rem';
        div.appendChild(btn);
        div.appendChild(canvas);
        container.appendChild(div);
      };
      img.src = url;
    });
});
<\/script>
</body>
</html>`;
  fs.writeFileSync(path.join(__dirname, 'public', 'convert-icons.html'), html);
}

generate().then(() => console.log('\n✅  Icon generation complete!'));
