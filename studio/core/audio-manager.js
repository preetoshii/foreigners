/**
 * Audio Manager
 * 
 * Handles loading and playing audio using Web Audio API.
 * Caches loaded audio buffers for reuse.
 * Detects phrase boundaries in audio files (for gibberish speech).
 * Plays sequences of phrases with crossfades.
 */

import { config } from '../utils/config.js';

// Phrase detection config
const ENERGY_WINDOW_MS = 10;           // Analyze in 10ms windows
const SILENCE_THRESHOLD = 0.005;       // RMS below this = silence (low - files have near-pure silence)
const MIN_SILENCE_MS = 150;            // Minimum silence duration to count as gap
const MIN_PHRASE_MS = 100;             // Minimum phrase duration to be valid
const PHRASE_CROSSFADE_MS = 5;         // Crossfade between phrases

export function createAudioManager() {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const cache = new Map();        // path -> AudioBuffer
  const phraseCache = new Map();  // path -> array of { start, end, duration }
  
  // Track current playback for stop/pause handling
  let currentSources = [];        // Array of active sources (for phrase sequences)
  let currentResolve = null;
  let stopFlag = false;

  /**
   * Load an audio file and cache it.
   * Also detects phrase boundaries and caches them.
   * Returns the AudioBuffer.
   */
  async function load(path) {
    // Return cached if we have it
    if (cache.has(path)) {
      return cache.get(path);
    }

    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`Failed to load audio: ${path} (${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    
    cache.set(path, audioBuffer);
    
    // Detect phrase boundaries and cache them
    const phrases = analyzePhraseBoundaries(audioBuffer);
    phraseCache.set(path, phrases);
    
    console.log(`[AudioManager] Loaded ${path}: ${phrases.length} phrases detected`);
    if (phrases.length > 0) {
      const durations = phrases.map(p => p.duration.toFixed(2) + 's').join(', ');
      console.log(`[AudioManager] Phrase durations: ${durations}`);
    }
    
    return audioBuffer;
  }

  /**
   * Analyze audio buffer and detect phrase boundaries.
   * Returns array of { start, end, duration } in seconds.
   * 
   * Algorithm:
   * 1. Compute RMS energy for each small window
   * 2. Classify windows as "silence" or "sound"
   * 3. Find silence gaps (consecutive silent windows above minimum duration)
   * 4. Phrases are the sound regions between gaps
   */
  function analyzePhraseBoundaries(audioBuffer) {
    const sampleRate = audioBuffer.sampleRate;
    const samples = audioBuffer.getChannelData(0);
    const windowSize = Math.floor(sampleRate * ENERGY_WINDOW_MS / 1000);
    const minSilenceWindows = Math.ceil(MIN_SILENCE_MS / ENERGY_WINDOW_MS);
    const minPhraseWindows = Math.ceil(MIN_PHRASE_MS / ENERGY_WINDOW_MS);
    
    // Step 1: Compute RMS for each window and classify as silence/sound
    const windows = [];
    for (let i = 0; i < samples.length; i += windowSize) {
      let sum = 0;
      const end = Math.min(i + windowSize, samples.length);
      for (let j = i; j < end; j++) {
        sum += samples[j] * samples[j];
      }
      const rms = Math.sqrt(sum / (end - i));
      windows.push({
        startSample: i,
        isSilent: rms < SILENCE_THRESHOLD,
      });
    }
    
    // Step 2: Find phrase regions (consecutive non-silent windows)
    const phrases = [];
    let phraseStartWindow = null;
    let consecutiveSilent = 0;
    
    for (let w = 0; w < windows.length; w++) {
      const win = windows[w];
      
      if (win.isSilent) {
        consecutiveSilent++;
        
        // If we were in a phrase and hit enough silence, end the phrase
        if (phraseStartWindow !== null && consecutiveSilent >= minSilenceWindows) {
          // Phrase ends at the window before silence started
          const phraseEndWindow = w - consecutiveSilent;
          const phraseLength = phraseEndWindow - phraseStartWindow + 1;
          
          if (phraseLength >= minPhraseWindows) {
            const startTime = windows[phraseStartWindow].startSample / sampleRate;
            const endTime = (windows[phraseEndWindow].startSample + windowSize) / sampleRate;
            phrases.push({
              start: startTime,
              end: endTime,
              duration: endTime - startTime,
            });
          }
          phraseStartWindow = null;
        }
      } else {
        // Sound detected
        if (phraseStartWindow === null) {
          // Start a new phrase
          phraseStartWindow = w;
        }
        consecutiveSilent = 0;
      }
    }
    
    // Handle phrase that extends to end of file
    if (phraseStartWindow !== null) {
      const phraseEndWindow = windows.length - 1 - consecutiveSilent;
      const phraseLength = phraseEndWindow - phraseStartWindow + 1;
      
      if (phraseLength >= minPhraseWindows) {
        const startTime = windows[phraseStartWindow].startSample / sampleRate;
        const endTime = Math.min(
          (windows[phraseEndWindow].startSample + windowSize) / sampleRate,
          audioBuffer.duration
        );
        phrases.push({
          start: startTime,
          end: endTime,
          duration: endTime - startTime,
        });
      }
    }
    
    return phrases;
  }

  /**
   * Get detected phrases for an audio file.
   * Returns array of { start, end, duration } or empty array if not analyzed.
   */
  function getPhrases(path) {
    return phraseCache.get(path) || [];
  }

  /**
   * Get the duration (in seconds) of a loaded audio file.
   */
  function getDuration(path) {
    const buffer = cache.get(path);
    if (!buffer) {
      throw new Error(`Audio not loaded: ${path}`);
    }
    return buffer.duration;
  }

  /**
   * Play a sequence of phrases from an audio file with crossfades.
   * 
   * @param {string} path - Path to the audio file (must be loaded first)
   * @param {Array} phrases - Array of { start, end, duration } to play in order
   * @returns {Promise} - Resolves when all phrases complete
   */
  function playPhraseSequence(path, phrases) {
    const buffer = cache.get(path);
    if (!buffer) {
      throw new Error(`Audio not loaded: ${path}`);
    }

    if (!phrases || phrases.length === 0) {
      return Promise.resolve();
    }

    // Stop any currently playing audio first
    stop();
    stopFlag = false;

    // Resume context if suspended (browser autoplay policy)
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    return new Promise((resolve) => {
      currentResolve = resolve;
      const crossfade = PHRASE_CROSSFADE_MS / 1000;
      let scheduledEnd = audioContext.currentTime;
      let lastSource = null;

      for (let i = 0; i < phrases.length; i++) {
        const phrase = phrases[i];
        
        // Schedule this phrase to start when previous ends (minus crossfade overlap)
        const startAt = i === 0 
          ? scheduledEnd 
          : scheduledEnd - crossfade;
        
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        
        const gainNode = audioContext.createGain();
        source.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // Fade in
        gainNode.gain.setValueAtTime(0, startAt);
        gainNode.gain.linearRampToValueAtTime(1, startAt + crossfade);
        
        // Fade out
        const fadeOutStart = startAt + phrase.duration - crossfade;
        if (fadeOutStart > startAt + crossfade) {
          gainNode.gain.setValueAtTime(1, fadeOutStart);
          gainNode.gain.linearRampToValueAtTime(0, startAt + phrase.duration);
        }
        
        source.start(startAt, phrase.start, phrase.duration);
        currentSources.push(source);
        
        scheduledEnd = startAt + phrase.duration;
        lastSource = source;
      }

      // Resolve when the last phrase ends
      if (lastSource) {
        lastSource.onended = () => {
          currentSources = [];
          if (currentResolve) {
            currentResolve();
            currentResolve = null;
          }
        };
      } else {
        resolve();
      }
    });
  }

  /**
   * Play a portion of an audio file with micro-fades.
   * (Legacy method - kept for compatibility)
   * 
   * @param {string} path - Path to the audio file (must be loaded first)
   * @param {number} startTime - Where to start in the audio (seconds)
   * @param {number} duration - How long to play (seconds)
   * @returns {Promise} - Resolves when playback completes
   */
  function play(path, startTime, duration) {
    const buffer = cache.get(path);
    if (!buffer) {
      throw new Error(`Audio not loaded: ${path}`);
    }

    // Stop any currently playing audio first
    stop();
    stopFlag = false;

    // Resume context if suspended (browser autoplay policy)
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    return new Promise((resolve) => {
      const source = audioContext.createBufferSource();
      source.buffer = buffer;

      // Create gain node for micro-fades
      const gainNode = audioContext.createGain();
      source.connect(gainNode);
      gainNode.connect(audioContext.destination);

      // Clamp startTime to valid range
      const safeStart = Math.max(0, Math.min(startTime, buffer.duration - 0.1));
      // Clamp duration so we don't exceed buffer
      const safeDuration = Math.min(duration, buffer.duration - safeStart);

      // Apply micro-fades
      const fadeTime = config.audioFadeMs / 1000; // Convert to seconds
      const now = audioContext.currentTime;
      
      // Fade in: start at 0, ramp to 1
      gainNode.gain.setValueAtTime(0, now);
      gainNode.gain.linearRampToValueAtTime(1, now + fadeTime);
      
      // Fade out: ramp to 0 before end
      const fadeOutStart = now + safeDuration - fadeTime;
      if (fadeOutStart > now + fadeTime) {
        // Only fade out if there's room after fade in
        gainNode.gain.setValueAtTime(1, fadeOutStart);
        gainNode.gain.linearRampToValueAtTime(0, now + safeDuration);
      }

      // Track current playback
      currentSources = [source];
      currentResolve = resolve;

      source.onended = () => {
        currentSources = [];
        if (currentResolve) {
          currentResolve();
          currentResolve = null;
        }
      };
      source.start(0, safeStart, safeDuration);
    });
  }

  /**
   * Stop current audio playback immediately.
   * Resolves the pending play() Promise so the loop can continue.
   */
  function stop() {
    stopFlag = true;
    for (const source of currentSources) {
      try {
        source.stop();
      } catch (e) {
        // Already stopped
      }
    }
    currentSources = [];
    if (currentResolve) {
      currentResolve();
      currentResolve = null;
    }
  }

  /**
   * Pause all audio (suspends the AudioContext).
   * All sources freeze in place and can be resumed.
   */
  function pause() {
    if (audioContext.state === 'running') {
      audioContext.suspend();
    }
  }

  /**
   * Resume all audio (resumes the AudioContext).
   * All sources continue from where they paused.
   */
  function resume() {
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
  }

  /**
   * Preload multiple audio files.
   */
  async function preloadAll(paths) {
    await Promise.all(paths.map(p => load(p)));
  }

  /**
   * Get the raw AudioBuffer for a loaded file (for waveform visualization).
   */
  function getBuffer(path) {
    return cache.get(path) || null;
  }

  return {
    load,
    getDuration,
    getPhrases,
    getBuffer,
    play,
    playPhraseSequence,
    stop,
    pause,
    resume,
    preloadAll,
    get context() { return audioContext; }
  };
}

