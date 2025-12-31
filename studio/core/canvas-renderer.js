/**
 * Canvas Renderer
 * 
 * Handles all visual rendering on the preview canvas.
 * Renders at a fixed internal resolution (1920x1080) and lets CSS scale.
 * This makes the canvas behave like a video - everything scales proportionally.
 * 
 * FRAME-PERFECT RENDERING (see RENDERING.md for details):
 * We use two techniques to eliminate ALL flickering:
 * 
 * 1. ImageBitmap (Frame Capture)
 *    - Video frames might not be decoded when we try to draw them
 *    - createImageBitmap() waits for decode, gives us a guaranteed-ready image
 *    - Essential after seeking or state changes
 * 
 * 2. Offscreen Buffer (Double Buffering)
 *    - We draw all layers to a hidden canvas first
 *    - Only copy to visible canvas when frame is complete
 *    - User never sees partial frames
 * 
 * Together = bulletproof. Canvas behaves exactly like a rasterized video.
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
  // We draw everything here first, then copy to visible canvas.
  // This prevents users from seeing partial frames during compositing.
  const buffer = document.createElement('canvas');
  buffer.width = BASE_WIDTH;
  buffer.height = BASE_HEIGHT;
  const bufferCtx = buffer.getContext('2d');
  
  // ===== CAPTURED FRAMES (ImageBitmap) =====
  // Video frames captured with createImageBitmap() — guaranteed decoded and ready.
  // Keys are video paths, values are ImageBitmap objects.
  let capturedFrames = new Map();
  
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
    
    async function loop() {
      if (!isAnimating) return;
      await render();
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

  // ===== FRAME CAPTURE (ImageBitmap) =====
  
  /**
   * Capture video frames as ImageBitmaps.
   * This ensures frames are fully decoded before we try to draw them.
   * Essential for preventing flicker after seeking or state changes.
   * 
   * @returns {Promise<Map>} Map of video paths to ImageBitmap objects
   */
  async function captureVideoFrames() {
    const { shot, scene, speaker, listener, videoManager } = currentState;
    
    if (!shot || !scene || !videoManager) {
      capturedFrames.clear();
      return;
    }
    
    const newFrames = new Map();
    const capturePromises = [];
    
    // Capture character video frames
    for (const slot of Object.values(shot.slots)) {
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
      
      const videoPath = getCharacterVideoPath(character, characterState || 'neutral', slot.angle);
      const video = videoManager.getVideo(videoPath);
      
      if (video && video.readyState >= 2) {
        // Capture this frame
        const promise = createImageBitmap(video)
          .then(bitmap => {
            newFrames.set(videoPath, bitmap);
          })
          .catch(() => {
            // Frame not ready yet, will use video directly as fallback
          });
        capturePromises.push(promise);
      }
    }
    
    // Capture background video frame if applicable
    const bgToUse = getActiveBackground();
    if (bgToUse && bgToUse.type === 'video' && bgToUse.data && bgToUse.data.readyState >= 2) {
      const bgKey = '__background__';
      const promise = createImageBitmap(bgToUse.data)
        .then(bitmap => {
          newFrames.set(bgKey, bitmap);
        })
        .catch(() => {});
      capturePromises.push(promise);
    }
    
    // Wait for all captures to complete
    await Promise.all(capturePromises);
    
    // Clean up old frames
    for (const bitmap of capturedFrames.values()) {
      bitmap.close();  // Release GPU memory
    }
    
    capturedFrames = newFrames;
  }

  /**
   * Main render function - draws all layers using double buffering.
   * 
   * Pipeline:
   * 1. Capture video frames (ImageBitmap) - guarantees frames are ready
   * 2. Composite all layers to offscreen buffer
   * 3. Copy complete frame to visible canvas (atomic, no partial frames)
   */
  async function render() {
    // Step 1: Capture video frames (ensures they're decoded)
    await captureVideoFrames();
    
    // Step 2: Composite to offscreen buffer
    bufferCtx.clearRect(0, 0, width, height);
    
    drawBackground(bufferCtx);
    drawCharacters(bufferCtx);
    drawSubtitles(bufferCtx);
    drawEffects(bufferCtx);
    
    // Step 3: Copy complete frame to visible canvas (atomic operation)
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(buffer, 0, 0);
  }

  // ===== Layer 0: Background =====
  
  /**
   * Get the currently active background based on shot config and speaker.
   * Used by both frame capture and drawing.
   */
  function getActiveBackground() {
    const { shot, scene, speaker } = currentState;
    
    if (shot && shot.background && scene && speaker) {
      if (shot.background === 'speaker-perspective') {
        const speakerSeat = scene.seats[speaker];
        return backgrounds[speakerSeat];
      } else if (shot.background === 'left' || shot.background === 'right') {
        return backgrounds[shot.background];
      } else if (shot.background === 'wide') {
        return backgrounds.left;  // Fallback for now
      }
    }
    
    return backgrounds.left;  // Default
  }
  
  /**
   * Draw background layer.
   * Uses captured ImageBitmap for video backgrounds (flicker-free).
   */
  function drawBackground(targetCtx) {
    const bgToUse = getActiveBackground();
    
    if (bgToUse) {
      // For video backgrounds, prefer captured frame (guaranteed ready)
      if (bgToUse.type === 'video') {
        const capturedBg = capturedFrames.get('__background__');
        if (capturedBg) {
          targetCtx.drawImage(capturedBg, 0, 0, width, height);
          return;
        }
        // Fallback to video element directly
        if (bgToUse.data && bgToUse.data.readyState >= 2) {
          targetCtx.drawImage(bgToUse.data, 0, 0, width, height);
          return;
        }
      }
      
      // Image background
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
  
  /**
   * Draw all character layers.
   * Uses captured ImageBitmaps for flicker-free rendering.
   */
  function drawCharacters(targetCtx) {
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
      
      // Get video path and try to use captured frame
      const videoPath = getCharacterVideoPath(character, characterState || 'neutral', slot.angle);
      
      // Prefer captured ImageBitmap (guaranteed ready, no flicker)
      const capturedFrame = capturedFrames.get(videoPath);
      const video = videoManager.getVideo(videoPath);
      
      // Use captured frame if available, otherwise fall back to video element
      const frameSource = capturedFrame || video;
      if (!frameSource) continue;
      
      // For video fallback, check readiness
      if (!capturedFrame && video && video.readyState < 2) continue;
      
      // Calculate position (possibly mirrored)
      let pos = { ...slot.position };
      let flipX = slot.flipX;
      
      if (shouldMirror) {
        pos.x = 1 - pos.x;
        flipX = !flipX;
      }
      
      // Draw the character
      drawCharacterFrame(targetCtx, frameSource, {
        position: pos,
        scale: slot.scale,
        blur: slot.blur,
        flipX: flipX,
        // For ImageBitmap, dimensions come from width/height
        sourceWidth: capturedFrame ? capturedFrame.width : video.videoWidth,
        sourceHeight: capturedFrame ? capturedFrame.height : video.videoHeight,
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
    // Path format: ../assets/characters/{char}/states/{state}/video/{angle}.mov
    // We need to match whatever file exists (.mov, .webm, .mp4)
    // For now, assume .mov — this should be resolved from manifest later
    const charLower = character.toLowerCase();
    const stateLower = state.toLowerCase();
    return `../assets/characters/${charLower}/states/${stateLower}/video/${angle}.mov`;
  }
  
  /**
   * Draw a single character frame on canvas.
   * 
   * @param {CanvasRenderingContext2D} targetCtx - Canvas context to draw to
   * @param {ImageBitmap|HTMLVideoElement} source - Frame source (ImageBitmap preferred)
   * @param {Object} options - Drawing options
   * @param {Object} options.position - { x, y } normalized 0-1, anchor is bottom-center
   * @param {number} options.scale - Size multiplier (1.0 = 70% of canvas height)
   * @param {number} options.blur - Blur amount in pixels (0 = sharp)
   * @param {boolean} options.flipX - Mirror horizontally
   * @param {number} options.sourceWidth - Width of source (for aspect ratio)
   * @param {number} options.sourceHeight - Height of source (for aspect ratio)
   */
  function drawCharacterFrame(targetCtx, source, { position, scale, blur, flipX, sourceWidth, sourceHeight }) {
    if (!source) return;
    
    targetCtx.save();
    
    // Calculate target dimensions
    // Scale 1.0 = character height is BASE_CHARACTER_HEIGHT_RATIO of canvas
    const targetHeight = height * BASE_CHARACTER_HEIGHT_RATIO * scale;
    const aspectRatio = sourceWidth / sourceHeight;
    const targetWidth = targetHeight * aspectRatio;
    
    // Position is bottom-center of character
    const drawX = position.x * width - targetWidth / 2;
    const drawY = position.y * height - targetHeight;
    
    // Apply blur if needed
    if (blur > 0) {
      targetCtx.filter = `blur(${blur}px)`;
    }
    
    // Apply horizontal flip if needed
    if (flipX) {
      targetCtx.translate(position.x * width, 0);
      targetCtx.scale(-1, 1);
      targetCtx.translate(-position.x * width, 0);
    }
    
    // Draw the frame (works for both ImageBitmap and HTMLVideoElement)
    targetCtx.drawImage(source, drawX, drawY, targetWidth, targetHeight);
    
    targetCtx.restore();
  }

  // ===== Layer 2: Subtitles =====
  
  /**
   * Draw subtitles layer.
   */
  function drawSubtitles(targetCtx) {
    if (!currentState.subtitle) return;
    
    targetCtx.save();
    
    const centerX = width / 2;
    
    // Empty/placeholder subtitles stay centered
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
    
    // Movie-style subtitles: bottom of screen with outline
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
      
      // Black outline
      targetCtx.strokeStyle = '#000';
      targetCtx.lineWidth = 5;
      targetCtx.lineJoin = 'round';
      targetCtx.miterLimit = 2;
      targetCtx.strokeText(line, centerX, y);
      
      // White fill
      targetCtx.fillStyle = '#fff';
      targetCtx.fillText(line, centerX, y);
    });
    
    targetCtx.restore();
  }

  // ===== Layer 3: Effects =====
  
  /**
   * Draw effects layer (future: transitions, filters, etc.).
   */
  function drawEffects(targetCtx) {
    // Placeholder - transitions, filters, etc.
  }

  // ===== Helpers =====
  
  /**
   * Wrap text to fit within a maximum width.
   * @param {CanvasRenderingContext2D} targetCtx - Context with font already set
   * @param {string} text - Text to wrap
   * @param {number} maxWidth - Maximum line width in pixels
   */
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
