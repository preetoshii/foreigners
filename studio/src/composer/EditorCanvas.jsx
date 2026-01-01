import { useRef, useEffect, useState } from 'react';

/**
 * Large canvas preview (display only)
 * Uses pre-generated thumbnail images for fast loading
 */

const BASE_WIDTH = 1920;
const BASE_HEIGHT = 1080;
const CHARACTER_HEIGHT_RATIO = 0.7;

export function EditorCanvas({ slots, mirrored = false }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [displaySize, setDisplaySize] = useState({ width: 640, height: 360 });
  
  // Loaded assets (lightweight thumbnails)
  const [background, setBackground] = useState(null);
  const [characterFrames, setCharacterFrames] = useState({});

  // Load background on mount
  useEffect(() => {
    loadBackground();
  }, []);

  // Load character frames when slots change (to get correct angles)
  useEffect(() => {
    loadCharacterFrames();
  }, [slots]);

  // Redraw when slots, assets, or mirrored state changes
  useEffect(() => {
    drawCanvas();
  }, [slots, background, characterFrames, displaySize, mirrored]);

  // Handle container resize
  useEffect(() => {
    function handleResize() {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const width = Math.min(rect.width - 32, 900);
        const height = width * (9 / 16);
        setDisplaySize({ width, height });
      }
    }
    
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  function loadBackground() {
    const img = new Image();
    img.onload = () => setBackground(img);
    img.onerror = () => console.warn('Failed to load background thumbnail');
    img.src = '/studio/thumbs/kitchen-left.png';
  }

  function loadCharacterFrames() {
    if (!slots) return;
    
    // Load thumbnail for each slot based on its angle
    // Use different characters for speaker vs listener roles
    const characterMap = {
      speaker: 'preet',
      listener: 'parth',
      first: 'preet',
      second: 'parth',
    };

    for (const [slotName, config] of Object.entries(slots)) {
      const character = characterMap[config.role] || 'preet';
      const angle = config.angle || 'front-34';
      const src = `/studio/thumbs/${character}-neutral-${angle}.png`;
      
      const img = new Image();
      img.onload = () => {
        setCharacterFrames(prev => ({ ...prev, [slotName]: img }));
      };
      img.onerror = () => console.warn(`Failed to load thumbnail: ${src}`);
      img.src = src;
    }
  }

  function drawCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    
    // Set internal resolution
    canvas.width = BASE_WIDTH;
    canvas.height = BASE_HEIGHT;

    // Draw background
    if (background) {
      ctx.drawImage(background, 0, 0, BASE_WIDTH, BASE_HEIGHT);
    } else {
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    }

    // Draw grid overlay for positioning reference
    drawGrid(ctx);

    // Draw characters
    if (!slots) return;

    // Sort by layer (lower = behind)
    const sortedSlots = Object.entries(slots)
      .sort((a, b) => (a[1].layer || 0) - (b[1].layer || 0));

    for (const [slotName, config] of sortedSlots) {
      drawCharacter(ctx, slotName, config);
    }

    // Draw slot labels on top
    sortedSlots.forEach(([slotName, config], index) => {
      drawSlotLabel(ctx, index + 1, config);
    });
  }

  function drawGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    
    // Vertical lines at 25%, 50%, 75%
    for (const x of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(x * BASE_WIDTH, 0);
      ctx.lineTo(x * BASE_WIDTH, BASE_HEIGHT);
      ctx.stroke();
    }
    
    // Horizontal lines
    for (const y of [0.25, 0.5, 0.75, 1.0]) {
      ctx.beginPath();
      ctx.moveTo(0, y * BASE_HEIGHT);
      ctx.lineTo(BASE_WIDTH, y * BASE_HEIGHT);
      ctx.stroke();
    }
    
    ctx.restore();
  }

  function drawCharacter(ctx, slotName, config) {
    // Get the frame for this slot (keyed by slotName, not role)
    const frame = characterFrames[slotName];
    if (!frame) {
      drawPlaceholderShape(ctx, config);
      return;
    }

    ctx.save();

    let pos = { ...(config.position || { x: 0.5, y: 0.5 }) };
    const scale = config.scale || 1;
    const blur = config.blur || 0;
    let flipX = config.flipX || false;
    
    // Apply mirroring if preview is mirrored
    if (mirrored) {
      pos.x = 1 - pos.x;
      flipX = !flipX;
    }

    // Same math as canvas-renderer.js
    const targetHeight = BASE_HEIGHT * CHARACTER_HEIGHT_RATIO * scale;
    const aspectRatio = frame.width / frame.height;
    const targetWidth = targetHeight * aspectRatio;
    
    const drawX = pos.x * BASE_WIDTH - targetWidth / 2;
    const drawY = pos.y * BASE_HEIGHT - targetHeight;

    if (blur > 0) {
      ctx.filter = `blur(${blur}px)`;
    }

    if (flipX) {
      ctx.translate(pos.x * BASE_WIDTH, 0);
      ctx.scale(-1, 1);
      ctx.translate(-pos.x * BASE_WIDTH, 0);
    }

    ctx.drawImage(frame, drawX, drawY, targetWidth, targetHeight);
    ctx.restore();
  }

  function drawPlaceholderShape(ctx, config) {
    ctx.save();
    
    let pos = { ...(config.position || { x: 0.5, y: 0.5 }) };
    if (mirrored) pos.x = 1 - pos.x;
    
    const scale = config.scale || 1;
    const x = pos.x * BASE_WIDTH;
    const y = pos.y * BASE_HEIGHT;
    const size = 150 * scale;

    ctx.globalAlpha = config.blur > 0 ? 0.4 : 0.7;
    ctx.fillStyle = config.role === 'speaker' ? '#4ade80' : '#60a5fa';
    
    // Head
    ctx.beginPath();
    ctx.arc(x, y - size * 0.7, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
    
    // Body
    ctx.beginPath();
    ctx.ellipse(x, y - size * 0.3, size * 0.25, size * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
  }

  function drawSlotLabel(ctx, slotNumber, config) {
    let pos = { ...(config.position || { x: 0.5, y: 0.5 }) };
    if (mirrored) pos.x = 1 - pos.x;
    
    const x = pos.x * BASE_WIDTH;
    const y = pos.y * BASE_HEIGHT;

    ctx.save();
    
    // Background pill
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    const text = `Slot ${slotNumber} (${config.role})`;
    ctx.font = 'bold 28px system-ui';
    const metrics = ctx.measureText(text);
    const padding = 16;
    const pillWidth = metrics.width + padding * 2;
    const pillHeight = 44;
    
    ctx.beginPath();
    ctx.roundRect(x - pillWidth / 2, y + 20, pillWidth, pillHeight, 8);
    ctx.fill();
    
    // Text
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 20 + pillHeight / 2);
    
    // Position indicator
    ctx.font = '22px monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillText(`(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`, x, y + 75);
    
    ctx.restore();
  }

  return (
    <div ref={containerRef} className="editor-canvas-container">
      <canvas
        ref={canvasRef}
        className="editor-canvas"
        style={{ width: displaySize.width, height: displaySize.height }}
      />
      {!background && Object.keys(characterFrames).length === 0 && (
        <div className="loading-assets">Loading thumbnails...</div>
      )}
    </div>
  );
}
