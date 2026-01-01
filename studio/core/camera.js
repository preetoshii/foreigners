/**
 * Camera System
 * 
 * Provides cinematic camera effects: zoom, pan, rotation, shake.
 * Camera is a viewport transform applied to the scene before rendering.
 */

// ============================================
// Easing Functions
// ============================================

const easings = {
  'linear': t => t,
  'ease-in': t => t * t,
  'ease-out': t => t * (2 - t),
  'ease-in-out': t => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
};

// ============================================
// Camera Presets
// ============================================

/**
 * Each preset defines target state changes and animation parameters.
 * Properties not specified remain unchanged.
 */
export const CAMERA_PRESETS = {
  // Zoom presets
  'push-in': {
    state: { zoom: 1.15 },
    duration: 300,
    easing: 'ease-out',
  },
  'push-in-slow': {
    state: { zoom: 1.15 },
    duration: 1000,
    easing: 'ease-in-out',
  },
  'pull-out': {
    state: { zoom: 1.0 },
    duration: 500,
    easing: 'ease-in-out',
  },
  'slow-zoom': {
    state: { zoom: 1.08 },
    duration: 'line',  // Special: matches line duration
    easing: 'linear',
  },
  
  // Shake presets
  'shake': {
    state: { shake: 2 },
    duration: 0,
    easing: 'linear',
  },
  'shake-intense': {
    state: { shake: 5 },
    duration: 0,
    easing: 'linear',
  },
  'shake-off': {
    state: { shake: 0 },
    duration: 0,
    easing: 'linear',
  },
  
  // Rotation presets
  'dutch': {
    state: { rotation: 4 * Math.PI / 180 },  // 4 degrees
    duration: 300,
    easing: 'ease-out',
  },
  'dutch-hard': {
    state: { rotation: 10 * Math.PI / 180 },  // 10 degrees
    duration: 300,
    easing: 'ease-out',
  },
  'straighten': {
    state: { rotation: 0 },
    duration: 300,
    easing: 'ease-in-out',
  },
  
  // Full reset
  'reset': {
    state: { zoom: 1.0, rotation: 0, x: 0, y: 0, shake: 1 },
    duration: 500,
    easing: 'ease-in-out',
  },
};

// Default camera state (subtle shake on by default)
export const DEFAULT_CAMERA_STATE = {
  x: 0,
  y: 0,
  zoom: 1.0,
  rotation: 0,
  shake: 1,  // Subtle shake by default
};

// ============================================
// Camera Manager
// ============================================

export function createCameraManager() {
  // Current interpolated camera state
  let currentState = { ...DEFAULT_CAMERA_STATE };
  
  // Animation state
  let animation = null;  // { from, to, startTime, duration, easing }
  
  // Camera track from timeline
  let cameraTrack = [];
  let trackIndex = 0;
  
  /**
   * Set the camera track (keyframes from timeline generator)
   */
  function setTrack(track) {
    cameraTrack = track || [];
    trackIndex = 0;
    currentState = { ...DEFAULT_CAMERA_STATE };
    animation = null;
  }
  
  /**
   * Apply a preset immediately or start animation
   */
  function applyPreset(presetName, currentTime, lineDuration = 1000) {
    const preset = CAMERA_PRESETS[presetName];
    if (!preset) {
      console.warn(`Unknown camera preset: ${presetName}`);
      return;
    }
    
    const targetState = { ...currentState, ...preset.state };
    let duration = preset.duration;
    
    // Handle 'line' duration (matches dialogue line duration)
    if (duration === 'line') {
      duration = lineDuration;
    }
    
    if (duration === 0) {
      // Instant change
      currentState = targetState;
      animation = null;
    } else {
      // Start animation
      animation = {
        from: { ...currentState },
        to: targetState,
        startTime: currentTime,
        duration,
        easing: preset.easing || 'linear',
      };
    }
  }
  
  /**
   * Update camera state based on current playback time.
   * Processes camera track and interpolates animations.
   */
  function update(currentTime) {
    // Process camera track events
    while (trackIndex < cameraTrack.length) {
      const keyframe = cameraTrack[trackIndex];
      if (keyframe.time <= currentTime) {
        applyPreset(keyframe.preset, keyframe.time, keyframe.lineDuration);
        trackIndex++;
      } else {
        break;
      }
    }
    
    // Interpolate animation
    if (animation) {
      const elapsed = currentTime - animation.startTime;
      const progress = Math.min(1, elapsed / animation.duration);
      const easedProgress = easings[animation.easing](progress);
      
      // Interpolate each property
      currentState = {};
      for (const key of Object.keys(animation.to)) {
        const from = animation.from[key] ?? DEFAULT_CAMERA_STATE[key];
        const to = animation.to[key];
        currentState[key] = from + (to - from) * easedProgress;
      }
      
      // Animation complete
      if (progress >= 1) {
        currentState = { ...animation.to };
        animation = null;
      }
    }
    
    return currentState;
  }
  
  /**
   * Get current camera state with per-frame shake applied.
   * Call this each render frame.
   */
  function getState(currentTime) {
    const state = update(currentTime);
    
    // Apply per-frame shake
    const shakeIntensity = state.shake || 0;
    const shakeX = shakeIntensity * (Math.random() - 0.5) * 2;
    const shakeY = shakeIntensity * (Math.random() - 0.5) * 2;
    
    return {
      ...state,
      shakeX,
      shakeY,
    };
  }
  
  /**
   * Reset camera to default state
   */
  function reset() {
    currentState = { ...DEFAULT_CAMERA_STATE };
    animation = null;
    trackIndex = 0;
  }
  
  /**
   * Seek to a specific time (for scrubbing)
   */
  function seekTo(time) {
    reset();
    // Re-process track up to this time
    for (const keyframe of cameraTrack) {
      if (keyframe.time <= time) {
        applyPreset(keyframe.preset, keyframe.time, keyframe.lineDuration);
        // Complete any animation instantly
        if (animation) {
          currentState = { ...animation.to };
          animation = null;
        }
      }
    }
    // Set track index for future updates
    trackIndex = cameraTrack.findIndex(k => k.time > time);
    if (trackIndex === -1) trackIndex = cameraTrack.length;
  }
  
  return {
    setTrack,
    applyPreset,
    update,
    getState,
    reset,
    seekTo,
    get currentState() { return currentState; },
  };
}

