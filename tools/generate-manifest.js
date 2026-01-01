/**
 * Asset Manifest Generator
 * 
 * Scans the assets folder and generates:
 * 1. manifest.json - list of all assets
 * 2. studio/thumbs/ - thumbnail images for Shot Composer
 * 
 * Run with: node tools/generate-manifest.js
 * 
 * Thumbnails are only regenerated if:
 * - The thumbnail doesn't exist
 * - The source file is newer than the thumbnail
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ASSETS_DIR = path.join(__dirname, '..', 'assets');
const OUTPUT_FILE = path.join(ASSETS_DIR, 'manifest.json');
const THUMBS_DIR = path.join(__dirname, '..', 'studio', 'thumbs');

// Check if ffmpeg is available
let hasFFmpeg = false;
try {
  execSync('ffmpeg -version', { stdio: 'ignore' });
  hasFFmpeg = true;
} catch {
  console.log('⚠️  ffmpeg not found - video thumbnails will be skipped');
  console.log('   Install ffmpeg for video thumbnail generation\n');
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function getFilesInDir(dir, extensions) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(file => extensions.some(ext => file.endsWith(ext)))
    .map(file => file);
}

function needsRegeneration(sourcePath, thumbPath) {
  if (!fs.existsSync(thumbPath)) return true;
  
  const sourceStat = fs.statSync(sourcePath);
  const thumbStat = fs.statSync(thumbPath);
  
  return sourceStat.mtime > thumbStat.mtime;
}

function generateVideoThumbnail(videoPath, thumbPath) {
  if (!hasFFmpeg) return false;
  
  try {
    ensureDir(path.dirname(thumbPath));
    // Use libvpx-vp9 decoder to properly handle VP9 alpha channels
    // -pix_fmt rgba ensures alpha is preserved in PNG output
    // -update 1 writes single image without sequence pattern warning
    execSync(`ffmpeg -y -c:v libvpx-vp9 -i "${videoPath}" -vframes 1 -vf "scale=400:-1" -pix_fmt rgba -update 1 "${thumbPath}" 2>/dev/null`);
    return true;
  } catch (err) {
    console.log(`   ⚠️  Failed to generate thumbnail for ${path.basename(videoPath)}`);
    return false;
  }
}

function generateImageThumbnail(imagePath, thumbPath) {
  try {
    ensureDir(path.dirname(thumbPath));
    // For images, just copy them (they're usually already reasonable size)
    // Could add resizing later with sharp if needed
    fs.copyFileSync(imagePath, thumbPath);
    return true;
  } catch (err) {
    console.log(`   ⚠️  Failed to copy thumbnail for ${path.basename(imagePath)}`);
    return false;
  }
}

function getThumbName(charName, stateName, videoFile) {
  // e.g., "preet-neutral-front-34.png" (PNG to preserve transparency)
  const baseName = path.basename(videoFile, path.extname(videoFile));
  return `${charName}-${stateName}-${baseName}.png`;
}

function getLocationThumbName(locName, bgFile) {
  // e.g., "kitchen-left.jpg"
  const baseName = path.basename(bgFile, path.extname(bgFile));
  const ext = bgFile.match(/\.(webm|mp4|mov)$/i) ? '.jpg' : path.extname(bgFile);
  return `${locName}-${baseName}${ext}`;
}

function scanCharacters() {
  const charactersDir = path.join(ASSETS_DIR, 'characters');
  if (!fs.existsSync(charactersDir)) return {};

  const characters = {};
  let generated = 0, skipped = 0;
  
  for (const charName of fs.readdirSync(charactersDir)) {
    const charPath = path.join(charactersDir, charName);
    if (!fs.statSync(charPath).isDirectory()) continue;
    if (charName.startsWith('.')) continue; // Skip hidden files

    const statesDir = path.join(charPath, 'states');
    if (!fs.existsSync(statesDir)) continue;

    characters[charName] = { states: {} };

    for (const stateName of fs.readdirSync(statesDir)) {
      const statePath = path.join(statesDir, stateName);
      if (!fs.statSync(statePath).isDirectory()) continue;
      if (stateName.startsWith('.')) continue;

      const audioDir = path.join(statePath, 'audio');
      const videoDir = path.join(statePath, 'video');

      const videoFiles = getFilesInDir(videoDir, ['.webm', '.mp4', '.mov']);
      
      characters[charName].states[stateName] = {
        audio: getFilesInDir(audioDir, ['.wav', '.mp3', '.ogg']),
        video: videoFiles
      };

      // Generate thumbnails for videos
      for (const videoFile of videoFiles) {
        const videoPath = path.join(videoDir, videoFile);
        const thumbName = getThumbName(charName, stateName, videoFile);
        const thumbPath = path.join(THUMBS_DIR, thumbName);
        
        if (needsRegeneration(videoPath, thumbPath)) {
          if (generateVideoThumbnail(videoPath, thumbPath)) {
            generated++;
            console.log(`   ✓ ${thumbName}`);
          }
        } else {
          skipped++;
        }
      }
    }
  }

  if (generated > 0 || skipped > 0) {
    console.log(`   Characters: ${generated} generated, ${skipped} skipped\n`);
  }

  return characters;
}

function scanLocations() {
  const locationsDir = path.join(ASSETS_DIR, 'locations');
  if (!fs.existsSync(locationsDir)) return {};

  const locations = {};
  let generated = 0, skipped = 0;
  
  for (const locName of fs.readdirSync(locationsDir)) {
    const locPath = path.join(locationsDir, locName);
    if (!fs.statSync(locPath).isDirectory()) continue;
    if (locName.startsWith('.')) continue;

    const backgroundsDir = path.join(locPath, 'backgrounds');
    const bgFiles = getFilesInDir(backgroundsDir, ['.jpg', '.jpeg', '.png', '.webm', '.mp4']);
    
    locations[locName] = {
      backgrounds: bgFiles
    };

    // Generate thumbnails for backgrounds
    for (const bgFile of bgFiles) {
      const bgPath = path.join(backgroundsDir, bgFile);
      const thumbName = getLocationThumbName(locName, bgFile);
      const thumbPath = path.join(THUMBS_DIR, thumbName);
      
      if (needsRegeneration(bgPath, thumbPath)) {
        const isVideo = /\.(webm|mp4|mov)$/i.test(bgFile);
        const success = isVideo 
          ? generateVideoThumbnail(bgPath, thumbPath)
          : generateImageThumbnail(bgPath, thumbPath);
        
        if (success) {
          generated++;
          console.log(`   ✓ ${thumbName}`);
        }
      } else {
        skipped++;
      }
    }
  }

  if (generated > 0 || skipped > 0) {
    console.log(`   Locations: ${generated} generated, ${skipped} skipped\n`);
  }

  return locations;
}

function generateManifest() {
  console.log('📦 Generating asset manifest...\n');
  
  ensureDir(THUMBS_DIR);
  
  console.log('🖼️  Generating thumbnails...\n');
  
  const manifest = {
    generated: new Date().toISOString(),
    characters: scanCharacters(),
    locations: scanLocations()
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(manifest, null, 2));
  console.log(`✅ Manifest saved: ${OUTPUT_FILE}\n`);
}

generateManifest();
