// Rasterises public/icon.svg into the PNG icons Android, iOS and desktop
// installers need. Run with: npm run icons
import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';

const svg = await readFile('public/icon.svg');
await mkdir('public/icons', { recursive: true });

// Regular icons keep the rounded square.
for (const size of [192, 512]) {
  await sharp(svg, { density: 512 }).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
}

// Maskable icon: Android crops it into a circle/squircle, so the artwork sits
// inside the central 80% "safe zone" on a full-bleed orange background.
const inner = await sharp(svg, { density: 512 }).resize(380, 380).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#ff7a59' } })
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile('public/icons/maskable-512.png');

// iOS home-screen icon: square, no transparency (iOS rounds the corners itself).
const ios = await sharp(svg, { density: 512 }).resize(150, 150).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#ff7a59' } })
  .composite([{ input: ios, gravity: 'center' }])
  .flatten({ background: '#ff7a59' })
  .png()
  .toFile('public/icons/apple-touch-icon.png');

console.log('Icons written to public/icons/');
