const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Sizes for standard Windows ICO
const sizes = [16, 32, 48, 64, 128, 256];
const iconPng = path.join(__dirname, '..', 'build', 'icon.png');
const iconIco = path.join(__dirname, '..', 'build', 'icon.ico');
const tempDir = path.join(__dirname, '..', 'build', 'temp_ico_pngs');

if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

try {
  const pngBuffers = [];
  for (const size of sizes) {
    const resizedPath = path.join(tempDir, `icon_${size}.png`);
    execSync(`sips -z ${size} ${size} "${iconPng}" --out "${resizedPath}"`, { stdio: 'pipe' });
    pngBuffers.push({
      size,
      buffer: fs.readFileSync(resizedPath),
    });
  }

  // Build ICO file format with embedded PNGs
  const numImages = pngBuffers.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let currentOffset = headerSize + numImages * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // ICO type = 1
  header.writeUInt16LE(numImages, 4);

  const dirEntries = [];
  for (const item of pngBuffers) {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(item.size === 256 ? 0 : item.size, 0); // width (0 = 256)
    entry.writeUInt8(item.size === 256 ? 0 : item.size, 1); // height
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(item.buffer.length, 8); // size of image in bytes
    entry.writeUInt32LE(currentOffset, 12); // offset of image data
    currentOffset += item.buffer.length;
    dirEntries.push(entry);
  }

  const finalIco = Buffer.concat([
    header,
    ...dirEntries,
    ...pngBuffers.map((p) => p.buffer),
  ]);

  fs.writeFileSync(iconIco, finalIco);
  console.log(`Successfully generated ${iconIco} with ${numImages} sizes (${sizes.join(', ')}).`);
} finally {
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch (e) {}
}
