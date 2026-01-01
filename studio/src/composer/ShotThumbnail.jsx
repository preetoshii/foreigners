import { useRef, useEffect, useState } from 'react';

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 270;
const CHARACTER_HEIGHT_RATIO = 0.7;

/**
 * Individual shot thumbnail with mini canvas preview using pre-generated thumbnails
 */
export function ShotThumbnail({ shot, onClick }) {
  const canvasRef = useRef(null);
  const [background, setBackground] = useState(null);
  const [frames, setFrames] = useState({});

  useEffect(() => {
    loadAssets();
  }, []);

  useEffect(() => {
    if (background || Object.keys(frames).length > 0) {
      drawThumbnail();
    }
  }, [shot, background, frames]);

  async function loadAssets() {
    // Load background thumbnail
    const bgImg = new Image();
    bgImg.onload = () => setBackground(bgImg);
    bgImg.src = '/studio/thumbs/kitchen-left.png';

    // Load character thumbnails (PNG for transparency)
    const placeholders = {
      speaker: '/studio/thumbs/preet-neutral-front-34.png',
      listener: '/studio/thumbs/parth-neutral-back-34.png',
    };

    for (const [role, src] of Object.entries(placeholders)) {
      const img = new Image();
      img.onload = () => setFrames(prev => ({ ...prev, [role]: img }));
      img.src = src;
    }
  }

  function drawThumbnail() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    // Draw background
    if (background) {
      ctx.drawImage(background, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    } else {
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    }

    // Draw characters
    const slots = shot.slots || {};
    const sortedSlots = Object.entries(slots)
      .sort((a, b) => (a[1].layer || 0) - (b[1].layer || 0));

    for (const [, config] of sortedSlots) {
      const frame = frames[config.role];
      if (!frame) continue;

      ctx.save();
      
      const pos = config.position || { x: 0.5, y: 0.5 };
      const scale = config.scale || 1;
      const blur = config.blur || 0;

      const targetHeight = THUMB_HEIGHT * CHARACTER_HEIGHT_RATIO * scale;
      const aspectRatio = frame.width / frame.height;
      const targetWidth = targetHeight * aspectRatio;
      
      const drawX = pos.x * THUMB_WIDTH - targetWidth / 2;
      const drawY = pos.y * THUMB_HEIGHT - targetHeight;

      if (blur > 0) {
        ctx.filter = `blur(${blur * 0.15}px)`; // Scale blur for thumbnail
      }

      if (config.flipX) {
        ctx.translate(pos.x * THUMB_WIDTH, 0);
        ctx.scale(-1, 1);
        ctx.translate(-pos.x * THUMB_WIDTH, 0);
      }

      ctx.drawImage(frame, drawX, drawY, targetWidth, targetHeight);
      ctx.restore();
    }
  }

  return (
    <div className="shot-thumbnail" onClick={onClick}>
      <div className="shot-thumbnail-preview">
        <canvas
          ref={canvasRef}
          width={THUMB_WIDTH}
          height={THUMB_HEIGHT}
          className="shot-thumbnail-canvas"
        />
      </div>
      <div className="shot-thumbnail-label">{shot.name}</div>
    </div>
  );
}
