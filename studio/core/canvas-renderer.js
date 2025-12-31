/**
 * Canvas Renderer
 * 
 * Handles all visual rendering on the preview canvas.
 * Renders at a fixed internal resolution (1920x1080) and lets CSS scale.
 * This makes the canvas behave like a video - everything scales proportionally.
 * 
 * Uses offscreen buffer (double buffering) to prevent partial frame updates.
 * All layers are composited to a hidden canvas, then copied atomically.
 * 
 * Layers (drawn in order):
 *   0. Background - location visuals (image or video)
 *   1. Characters - character video frames (sorted by slot layer)
 *   2. Subtitles  - dialogue text
 *   3. Effects    - post-processing, transitions (future)
 */

// Fixed internal resolution (like a video)
const BASE_WIDTH = 1920;
const BASE_HEIGHT = 1080;

// Default scale: 1.0 = character height is 70% of canvas height
const BASE_CHARACTER_HEIGHT_RATIO = 0.7;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  
  // Set fixed internal resolution once
  canvas.width = BASE_WIDTH;
  canvas.height = BASE_HEIGHT;
  
  // Use fixed dimensions for all rendering
  const width = BASE_WIDTH;
  const height = BASE_HEIGHT;
  
  // ===== OFFSCREEN BUFFER (Double Buffering) =====
  const buffer = document.createElement('canvas');
  buffer.width = BASE_WIDTH;
  buffer.height = BASE_HEIGHT;
  const bufferCtx = buffer.getContext('2d');
  
  // Cached backgrounds (left and right)
  let backgrounds = { left: null, right: null };
  
  // Animation loop
  let animationId = null;
  let isAnimating = false;
  
  // Current frame data
  let currentState = {
    location: null,
    speaker: null,
    speakerState: null,
    listener: null,
    listenerState: null,
    subtitle: null,
    isSubtitleEmpty: false,
    scene: null,
    shot: null,
    videoManager: null,
  };

  function resize(w, h) {
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  function setState(newState) {
    currentState = { ...currentState, ...newState };
    render();
  }
  
  function setBackgrounds(leftBg, rightBg) {
    backgrounds = { left: leftBg, right: rightBg };
  }
  
  function startAnimationLoop() {
    if (isAnimating) return;
    isAnimating = true;
    
    function loop() {
      if (!isAnimating) return;
      render();
      animationId = requestAnimationFrame(loop);
    }
    loop();
  }
  
  function stopAnimationLoop() {
    isAnimating = false;
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  /**
   * Main render - composite all layers to buffer, then copy to visible canvas.
   */
  function render() {
    // Draw all layers to buffer
    bufferCtx.clearRect(0, 0, width, height);
    drawBackground(bufferCtx);
    drawCharacters(bufferCtx);
    drawSubtitles(bufferCtx);
    drawEffects(bufferCtx);
    
    // Copy complete frame to visible canvas (atomic)
    ctx.drawImage(buffer, 0, 0);
  }

  // ===== Layer 0: Background =====
  
  function getActiveBackground() {
    const { shot, scene, speaker } = currentState;
    
    if (shot && shot.background && scene && speaker) {
      if (shot.background === 'speaker-perspective') {
        const speakerSeat = scene.seats[speaker];
        return backgrounds[speakerSeat];
      } else if (shot.background === 'left' || shot.background === 'right') {
        return backgrounds[shot.background];
      } else if (shot.background === 'wide') {
        return backgrounds.left;
      }
    }
    
    return backgrounds.left;
  }
  
  function drawBackground(targetCtx) {
    const bgToUse = getActiveBackground();
    
    if (bgToUse) {
      if (bgToUse.type === 'video' && bgToUse.data && bgToUse.data.readyState >= 2) {
        targetCtx.drawImage(bgToUse.data, 0, 0, width, height);
        return;
      }
      if (bgToUse.type === 'image' && bgToUse.data) {
        targetCtx.drawImage(bgToUse.data, 0, 0, width, height);
        return;
      }
    }
    
    // Fallback: solid dark background
    targetCtx.fillStyle = '#0a0a0a';
    targetCtx.fillRect(0, 0, width, height);
  }

  // ===== Layer 1: Characters =====
  
  function drawCharacters(targetCtx) {
    const { shot, scene, speaker, listener, videoManager } = currentState;
    
    if (!shot || !scene || !videoManager) return;
    
    const speakerSeat = scene.seats[speaker];
    const shouldMirror = shot.mirrorWhenSpeakerOnRight && speakerSeat === 'right';
    
    // Sort slots by layer (back to front)
    const slots = Object.values(shot.slots).sort((a, b) => a.layer - b.layer);
    
    for (const slot of slots) {
      const character = resolveRole(slot.role, {
        speaker,
        listener,
        first: scene.first,
        second: scene.second,
      });
      
      if (!character) continue;
      
      const characterState = character === speaker 
        ? currentState.speakerState 
        : currentState.listenerState;
      
      const videoPattern = getCharacterVideoPattern(character, characterState || 'neutral', slot.angle);
      const video = videoManager.findVideo(videoPattern);
      
      // Skip if video not ready
      if (!video || video.readyState < 2) continue;
      
      // Calculate position (mirror if needed)
      let pos = { ...slot.position };
      let flipX = slot.flipX;
      
      if (shouldMirror) {
        pos.x = 1 - pos.x;
        flipX = !flipX;
      }
      
      drawCharacterFrame(targetCtx, video, {
        position: pos,
        scale: slot.scale,
        blur: slot.blur,
        flipX: flipX,
      });
    }
  }
  
  function resolveRole(role, context) {
    switch (role) {
      case 'speaker': return context.speaker;
      case 'listener': return context.listener;
      case 'first': return context.first;
      case 'second': return context.second;
      default: return null;
    }
  }
  
  /**
   * Get a pattern to match character video (extension-agnostic).
   */
  function getCharacterVideoPattern(character, state, angle) {
    const charLower = character.toLowerCase();
    const stateLower = state.toLowerCase();
    return `${charLower}/states/${stateLower}/video/${angle}`;
  }
  
  function drawCharacterFrame(targetCtx, video, { position, scale, blur, flipX }) {
    if (!video || video.readyState < 2) return;
    
    targetCtx.save();
    
    // Calculate dimensions preserving aspect ratio
    const targetHeight = height * BASE_CHARACTER_HEIGHT_RATIO * scale;
    const aspectRatio = video.videoWidth / video.videoHeight;
    const targetWidth = targetHeight * aspectRatio;
    
    // Position anchor is bottom-center
    const drawX = position.x * width - targetWidth / 2;
    const drawY = position.y * height - targetHeight;
    
    if (blur > 0) {
      targetCtx.filter = `blur(${blur}px)`;
    }
    
    if (flipX) {
      targetCtx.translate(position.x * width, 0);
      targetCtx.scale(-1, 1);
      targetCtx.translate(-position.x * width, 0);
    }
    
    targetCtx.drawImage(video, drawX, drawY, targetWidth, targetHeight);
    targetCtx.restore();
  }

  // ===== Layer 2: Subtitles =====
  
  function drawSubtitles(targetCtx) {
    if (!currentState.subtitle) return;
    
    targetCtx.save();
    
    const centerX = width / 2;
    
    if (currentState.isSubtitleEmpty) {
      const centerY = height / 2;
      const fontSize = 36;
      const lineHeight = 48;
      
      targetCtx.font = `400 ${fontSize}px "Instrument Sans", system-ui, sans-serif`;
      targetCtx.fillStyle = '#666';
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      
      const maxWidth = width * 0.8;
      const lines = wrapText(targetCtx, currentState.subtitle, maxWidth);
      const totalHeight = lines.length * lineHeight;
      const startY = centerY - totalHeight / 2 + lineHeight / 2;
      
      lines.forEach((line, i) => {
        targetCtx.fillText(line, centerX, startY + i * lineHeight);
      });
      
      targetCtx.restore();
      return;
    }
    
    // Movie-style subtitles
    const fontSize = 52;
    const lineHeight = 64;
    const bottomMargin = height * 0.10;
    
    targetCtx.font = `500 ${fontSize}px Arial, Helvetica, sans-serif`;
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'bottom';
    
    const maxWidth = width * 0.85;
    const lines = wrapText(targetCtx, currentState.subtitle, maxWidth);
    const totalHeight = lines.length * lineHeight;
    const startY = height - bottomMargin - totalHeight + lineHeight;
    
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      
      targetCtx.strokeStyle = '#000';
      targetCtx.lineWidth = 5;
      targetCtx.lineJoin = 'round';
      targetCtx.miterLimit = 2;
      targetCtx.strokeText(line, centerX, y);
      
      targetCtx.fillStyle = '#fff';
      targetCtx.fillText(line, centerX, y);
    });
    
    targetCtx.restore();
  }

  // ===== Layer 3: Effects =====
  
  function drawEffects(targetCtx) {
    // Placeholder
  }

  // ===== Helpers =====
  
  function wrapText(targetCtx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';
    
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = targetCtx.measureText(testLine);
      
      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    
    if (currentLine) lines.push(currentLine);
    return lines.length ? lines : [text];
  }

  return {
    resize,
    setState,
    setBackgrounds,
    render,
    startAnimationLoop,
    stopAnimationLoop,
    get canvas() { return canvas; },
    get context() { return ctx; },
    get width() { return width; },
    get height() { return height; },
  };
}
