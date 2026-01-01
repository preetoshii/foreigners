/**
 * Canvas Renderer
 * 
 * Renders the preview at a fixed internal resolution (1920x1080).
 * CSS scales the canvas to fit the container.
 * 
 * Layers (drawn in order):
 *   0. Background - location image or video
 *   1. Characters - video frames positioned by shot config
 *   2. Subtitles  - dialogue text
 */

const BASE_WIDTH = 1920;
const BASE_HEIGHT = 1080;
const CHARACTER_HEIGHT_RATIO = 0.7;  // Scale 1.0 = 70% of canvas height

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  
  canvas.width = BASE_WIDTH;
  canvas.height = BASE_HEIGHT;
  
  const width = BASE_WIDTH;
  const height = BASE_HEIGHT;
  
  let backgrounds = { left: null, right: null };
  let animationId = null;
  let isAnimating = false;
  let activeVideos = new Set();  // Videos drawn this frame
  
  let state = {
    speaker: null,
    speakerState: null,
    listener: null,
    listenerState: null,
    subtitle: null,
    isSubtitleEmpty: false,
    scene: null,
    shot: null,
    videoManager: null,
    freezeCharacters: false,  // When true, show first frame for speaker (pause events)
    camera: null,             // Camera state { zoom, rotation, x, y, shakeX, shakeY }
  };

  function resize(w, h) {
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  function setState(newState) {
    state = { ...state, ...newState };
    render();
  }
  
  function setBackgrounds(left, right) {
    backgrounds = { left, right };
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

  function render() {
    ctx.clearRect(0, 0, width, height);
    
    // Track which videos are active this frame
    const previousActive = activeVideos;
    activeVideos = new Set();
    
    // Apply camera transform
    const cam = state.camera || { zoom: 1, rotation: 0, x: 0, y: 0, shakeX: 0, shakeY: 0 };
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.rotate(cam.rotation + (cam.shakeRot || 0));
    ctx.translate(-width / 2 + (cam.x || 0) + (cam.shakeX || 0), -height / 2 + (cam.y || 0) + (cam.shakeY || 0));
    
    drawBackground();
    drawCharacters();
    
    ctx.restore();
    
    // Subtitles rendered outside camera transform (always readable)
    drawSubtitles();
    
    // Pause videos that are no longer active
    for (const video of previousActive) {
      if (!activeVideos.has(video) && !video.paused) {
        video.pause();
      }
    }
  }

  // ===== Background =====
  
  function drawBackground() {
    const { shot, scene, speaker } = state;
    let bg = backgrounds.left;  // Default
    
    // Pick background based on shot config
    if (shot?.background === 'speaker-perspective' && scene && speaker) {
      const seat = scene.seats[speaker];
      bg = backgrounds[seat] || backgrounds.left;
    }
    
    if (bg?.type === 'video' && bg.data?.readyState >= 2) {
      ctx.drawImage(bg.data, 0, 0, width, height);
    } else if (bg?.type === 'image' && bg.data) {
      ctx.drawImage(bg.data, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, width, height);
    }
  }

  // ===== Characters =====
  
  function drawCharacters() {
    const { shot, scene, speaker, listener, videoManager } = state;
    if (!shot || !scene || !videoManager) return;
    
    const speakerSeat = scene.seats[speaker];
    const shouldMirror = shot.mirrorWhenSpeakerOnRight && speakerSeat === 'right';
    
    // Sort slots by layer (back to front)
    const slots = Object.values(shot.slots).sort((a, b) => a.layer - b.layer);
    
    for (const slot of slots) {
      // Figure out which character fills this slot
      let character = null;
      if (slot.role === 'speaker') character = speaker;
      else if (slot.role === 'listener') character = listener;
      else if (slot.role === 'first') character = scene.first;
      else if (slot.role === 'second') character = scene.second;
      
      if (!character) continue;
      
      // Get character's state
      const charState = character === speaker ? state.speakerState : state.listenerState;
      
      // Find the video (extension-agnostic)
      const pattern = `${character.toLowerCase()}/states/${(charState || 'neutral').toLowerCase()}/video/${slot.angle}`;
      const video = videoManager.findVideo(pattern);
      
      // Draw if video exists and has dimensions
      if (!video || !video.videoWidth) continue;
      
      // Track as active
      activeVideos.add(video);
      
      // Freeze speaker on first frame during pause (listener keeps animating)
      const isSpeaker = character === speaker;
      if (state.freezeCharacters && isSpeaker) {
        if (!video.paused) {
          video.pause();
          video.currentTime = 0;
        }
      } else {
        // Ensure video is playing when not frozen
        if (video.paused) {
          video.play().catch(() => {});
        }
      }
      
      // Calculate position
      let pos = { ...slot.position };
      let flipX = slot.flipX;
      
      if (shouldMirror) {
        pos.x = 1 - pos.x;
        flipX = !flipX;
      }
      
      // Draw
      drawCharacter(video, pos, slot.scale, slot.blur, flipX);
    }
  }
  
  function drawCharacter(video, position, scale, blur, flipX) {
    ctx.save();
    
    const targetHeight = height * CHARACTER_HEIGHT_RATIO * scale;
    const aspectRatio = video.videoWidth / video.videoHeight;
    const targetWidth = targetHeight * aspectRatio;
    
    const drawX = position.x * width - targetWidth / 2;
    const drawY = position.y * height - targetHeight;
    
    if (blur > 0) {
      ctx.filter = `blur(${blur}px)`;
    }
    
    if (flipX) {
      ctx.translate(position.x * width, 0);
      ctx.scale(-1, 1);
      ctx.translate(-position.x * width, 0);
    }
    
    ctx.drawImage(video, drawX, drawY, targetWidth, targetHeight);
    ctx.restore();
  }

  // ===== Subtitles =====
  
  function drawSubtitles() {
    if (!state.subtitle) return;
    
    ctx.save();
    const centerX = width / 2;
    
    if (state.isSubtitleEmpty) {
      // Centered placeholder text
      ctx.font = `400 36px "Instrument Sans", system-ui, sans-serif`;
      ctx.fillStyle = '#666';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.subtitle, centerX, height / 2);
      ctx.restore();
      return;
    }
    
    // Movie-style subtitles at bottom
    const fontSize = 52;
    const lineHeight = 64;
    const bottomMargin = height * 0.10;
    
    ctx.font = `500 ${fontSize}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    
    const lines = wrapText(state.subtitle, width * 0.85);
    const startY = height - bottomMargin - (lines.length - 1) * lineHeight;
    
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      
      // Black outline
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, centerX, y);
      
      // White fill
      ctx.fillStyle = '#fff';
      ctx.fillText(line, centerX, y);
    });
    
    ctx.restore();
  }
  
  function wrapText(text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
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
    get width() { return width; },
    get height() { return height; },
  };
}

