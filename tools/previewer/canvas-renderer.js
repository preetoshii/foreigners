/**
 * Canvas Renderer
 * 
 * Handles all visual rendering on the preview canvas.
 * Renders at a fixed internal resolution (1920x1080) and lets CSS scale.
 * This makes the canvas behave like a video - everything scales proportionally.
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
    // Scene info (from timeline)
    scene: null,         // { first, second, seats }
    // Shot config
    shot: null,
    // Asset managers
    videoManager: null,
  };

  /**
   * Resize is now just CSS - internal resolution stays fixed
   */
  function resize(w, h) {
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  /**
   * Update the current state and re-render
   */
  function setState(newState) {
    currentState = { ...currentState, ...newState };
    render();
  }
  
  /**
   * Set the backgrounds for the scene (left and right).
   * Each can be { type: 'image' | 'video', data: Image | HTMLVideoElement } or null.
   */
  function setBackgrounds(leftBg, rightBg) {
    backgrounds = { left: leftBg, right: rightBg };
  }
  
  /**
   * Start continuous render loop (for video animation).
   */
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
  
  /**
   * Stop continuous render loop.
   */
  function stopAnimationLoop() {
    isAnimating = false;
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  /**
   * Main render function - draws all layers
   */
  function render() {
    ctx.clearRect(0, 0, width, height);
    
    drawBackground();
    drawCharacters();
    drawSubtitles();
    drawEffects();
  }

  // ===== Layer 0: Background =====
  function drawBackground() {
    const { shot, scene, speaker } = currentState;
    
    // Determine which background to use based on shot config and speaker
    let bgToUse = null;
    
    if (shot && shot.background && scene && speaker) {
      // Shot config tells us how to pick the background
      if (shot.background === 'speaker-perspective') {
        // Use the background from the speaker's seat perspective
        const speakerSeat = scene.seats[speaker];
        bgToUse = backgrounds[speakerSeat];  // 'left' or 'right'
      } else if (shot.background === 'left' || shot.background === 'right') {
        bgToUse = backgrounds[shot.background];
      } else if (shot.background === 'wide') {
        // Future: use a wide shot background
        bgToUse = backgrounds.left;  // Fallback for now
      }
    } else {
      // No shot config, just use left as default
      bgToUse = backgrounds.left;
    }
    
    // Draw the selected background
    if (bgToUse) {
      if (bgToUse.type === 'video' && bgToUse.data) {
        ctx.drawImage(bgToUse.data, 0, 0, width, height);
        return;
      }
      if (bgToUse.type === 'image' && bgToUse.data) {
        ctx.drawImage(bgToUse.data, 0, 0, width, height);
        return;
      }
    }
    
    // Fallback: solid dark background
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);
  }

  // ===== Layer 1: Characters =====
  function drawCharacters() {
    const { shot, scene, speaker, listener, videoManager } = currentState;
    
    // Need shot config and scene info to draw characters
    if (!shot || !scene || !videoManager) return;
    
    // Determine if we should mirror (speaker on right seat)
    const speakerSeat = scene.seats[speaker];
    const shouldMirror = shot.mirrorWhenSpeakerOnRight && speakerSeat === 'right';
    
    // Get slots sorted by layer (lower layers drawn first = behind)
    const slots = Object.values(shot.slots).sort((a, b) => a.layer - b.layer);
    
    for (const slot of slots) {
      // Resolve which character fills this slot
      const character = resolveRole(slot.role, {
        speaker,
        listener,
        first: scene.first,
        second: scene.second,
      });
      
      if (!character) continue;
      
      // Get character's current state
      const characterState = character === speaker 
        ? currentState.speakerState 
        : currentState.listenerState;
      
      // Get video for this character/state/angle
      const videoPath = getCharacterVideoPath(character, characterState || 'neutral', slot.angle);
      const video = videoManager.getVideo(videoPath);
      
      if (!video) continue;
      
      // Calculate position (possibly mirrored)
      let pos = { ...slot.position };
      let flipX = slot.flipX;
      
      if (shouldMirror) {
        pos.x = 1 - pos.x;
        flipX = !flipX;
      }
      
      // Draw the character
      drawCharacterFrame(video, {
        position: pos,
        scale: slot.scale,
        blur: slot.blur,
        flipX: flipX,
      });
    }
  }
  
  /**
   * Resolve a role to an actual character name.
   */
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
   * Get the video path for a character/state/angle combination.
   */
  function getCharacterVideoPath(character, state, angle) {
    // Path format: ../../assets/characters/{char}/states/{state}/video/{angle}.mov
    // We need to match whatever file exists (.mov, .webm, .mp4)
    // For now, assume .mov — this should be resolved from manifest later
    const charLower = character.toLowerCase();
    const stateLower = state.toLowerCase();
    return `../../assets/characters/${charLower}/states/${stateLower}/video/${angle}.mov`;
  }
  
  /**
   * Draw a single character video frame on canvas.
   * 
   * @param {HTMLVideoElement} video - Video element to draw from
   * @param {Object} options - Drawing options
   * @param {Object} options.position - { x, y } normalized 0-1, anchor is bottom-center
   * @param {number} options.scale - Size multiplier (1.0 = 70% of canvas height)
   * @param {number} options.blur - Blur amount in pixels (0 = sharp)
   * @param {boolean} options.flipX - Mirror horizontally
   */
  function drawCharacterFrame(video, { position, scale, blur, flipX }) {
    if (!video || video.readyState < 2) return;  // Not ready
    
    ctx.save();
    
    // Calculate target dimensions
    // Scale 1.0 = character height is BASE_CHARACTER_HEIGHT_RATIO of canvas
    const targetHeight = height * BASE_CHARACTER_HEIGHT_RATIO * scale;
    const aspectRatio = video.videoWidth / video.videoHeight;
    const targetWidth = targetHeight * aspectRatio;
    
    // Position is bottom-center of character
    const drawX = position.x * width - targetWidth / 2;
    const drawY = position.y * height - targetHeight;
    
    // Apply blur if needed
    if (blur > 0) {
      ctx.filter = `blur(${blur}px)`;
    }
    
    // Apply horizontal flip if needed
    if (flipX) {
      ctx.translate(position.x * width, 0);
      ctx.scale(-1, 1);
      ctx.translate(-position.x * width, 0);
    }
    
    // Draw the video frame
    ctx.drawImage(video, drawX, drawY, targetWidth, targetHeight);
    
    ctx.restore();
  }

  // ===== Layer 2: Subtitles =====
  function drawSubtitles() {
    if (!currentState.subtitle) return;
    
    ctx.save();
    
    const centerX = width / 2;
    
    // Empty/placeholder subtitles stay centered
    if (currentState.isSubtitleEmpty) {
      const centerY = height / 2;
      const fontSize = 36;
      const lineHeight = 48;
      
      ctx.font = `400 ${fontSize}px "Instrument Sans", system-ui, sans-serif`;
      ctx.fillStyle = '#666';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      const maxWidth = width * 0.8;
      const lines = wrapText(currentState.subtitle, maxWidth);
      const totalHeight = lines.length * lineHeight;
      const startY = centerY - totalHeight / 2 + lineHeight / 2;
      
      lines.forEach((line, i) => {
        ctx.fillText(line, centerX, startY + i * lineHeight);
      });
      
      ctx.restore();
      return;
    }
    
    // Movie-style subtitles: bottom of screen with outline
    const fontSize = 52;
    const lineHeight = 64;
    const bottomMargin = height * 0.10;
    
    ctx.font = `500 ${fontSize}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    
    const maxWidth = width * 0.85;
    const lines = wrapText(currentState.subtitle, maxWidth);
    const totalHeight = lines.length * lineHeight;
    const startY = height - bottomMargin - totalHeight + lineHeight;
    
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      
      // Black outline
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(line, centerX, y);
      
      // White fill
      ctx.fillStyle = '#fff';
      ctx.fillText(line, centerX, y);
    });
    
    ctx.restore();
  }

  // ===== Layer 3: Effects =====
  function drawEffects() {
    // Placeholder - transitions, filters, etc.
  }

  // ===== Helpers =====
  
  function wrapText(text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';
    
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = ctx.measureText(testLine);
      
      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    
    if (currentLine) {
      lines.push(currentLine);
    }
    
    return lines.length ? lines : [text];
  }

  // Return public API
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
