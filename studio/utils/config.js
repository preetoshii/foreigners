/**
 * Previewer Configuration
 * 
 * Timing and duration settings for episode playback.
 */

export const config = {
  // ===== Speech Duration =====
  
  // Milliseconds per word when estimating speech duration
  msPerWord: 400,
  
  // Minimum duration for any text (handles short words like "Oh")
  minDurationMs: 500,
  
  // ===== Pauses & Gaps =====
  
  // Duration for explicit pause events [...] (ms)
  pauseDurationMs: 2000,
  
  // Gap when speaker changes (ms)
  speakerGapMs: 520,
  
  // Gap when same speaker changes emotional state (ms)
  stateChangeGapMs: 200,
  
  // ===== Location Changes =====
  
  // Duration for location change (0 = instant)
  locationDurationMs: 0,

  // ===== Audio =====
  
  // Micro-fade duration at start/end of audio clips (ms)
  // Helps smooth any remaining clicks after energy detection
  audioFadeMs: 60,
};


/**
 * Shot Composer Configuration
 * 
 * Placeholder assets used for visual preview in the Shot Composer.
 */
export const COMPOSER_CONFIG = {
  // Default placeholder assets for Shot Composer thumbnails and editor
  // Uses first frame extracted from these videos
  placeholders: {
    speaker: '/assets/characters/preet/states/neutral/video/front-34.webm',
    listener: '/assets/characters/parth/states/neutral/video/front-34.webm',
  },
};

