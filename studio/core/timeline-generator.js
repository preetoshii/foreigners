/**
 * Timeline Generator
 * 
 * Takes parsed events and generates a timeline with computed timings.
 * Each event gets: duration, startTime, endTime
 * Text events also get: audioPath, selectedPhrases
 * Camera events generate a separate cameraTrack for cinematic effects.
 * 
 * Selects random phrases (seeded) that fit within the target duration.
 * Phrases play to completion - no cutting mid-phrase.
 */

import { createRandom } from '../utils/seeded-random-utility.js';
import { config } from '../utils/config.js';

/**
 * Estimate how long a piece of text should take to "speak"
 */
function estimateDuration(text) {
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);
  const wordMs = words.length * config.msPerWord;
  return Math.max(config.minDurationMs, wordMs);
}

/**
 * Fisher-Yates shuffle using seeded random
 */
function shuffle(array, random) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random.next() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Select phrases that fit within target duration.
 * Uses seeded random for deterministic selection.
 * 
 * Strategy:
 * - Shuffle phrase indices
 * - Greedily add phrases until we'd exceed target
 * - If nothing fits, pick the shortest phrase (allow overflow)
 * 
 * @param {Array} phrases - Array of { start, end, duration }
 * @param {number} targetDuration - Target duration in seconds
 * @param {Object} random - Seeded random instance
 * @returns {Array} - Selected phrases in playback order
 */
function selectPhrases(phrases, targetDuration, random) {
  if (!phrases || phrases.length === 0) {
    return [];
  }
  
  // Shuffle indices for random selection order
  const indices = shuffle([...Array(phrases.length).keys()], random);
  
  const selected = [];
  let totalDuration = 0;
  
  for (const i of indices) {
    const phrase = phrases[i];
    if (totalDuration + phrase.duration <= targetDuration) {
      selected.push(phrase);
      totalDuration += phrase.duration;
    }
  }
  
  // Edge case: if nothing fits, pick the shortest phrase (allow overflow)
  if (selected.length === 0) {
    const shortest = phrases.reduce((a, b) => a.duration < b.duration ? a : b);
    selected.push(shortest);
  }
  
  // Shuffle the final selection so playback order is also random
  return shuffle(selected, random);
}

/**
 * Resolve the audio path for a character/state combination
 */
function resolveAudioPath(character, state, manifest) {
  const charLower = character.toLowerCase();
  const stateLower = state.toLowerCase();
  
  const charData = manifest.characters?.[charLower];
  if (!charData) {
    console.warn(`Character not found in manifest: ${character}`);
    return null;
  }
  
  const stateData = charData.states?.[stateLower];
  if (!stateData) {
    console.warn(`State not found for ${character}: ${state}`);
    // Fall back to neutral if available
    const neutralState = charData.states?.neutral;
    if (neutralState?.audio?.length > 0) {
      return `../assets/characters/${charLower}/states/neutral/audio/${neutralState.audio[0]}`;
    }
    return null;
  }
  
  if (!stateData.audio || stateData.audio.length === 0) {
    console.warn(`No audio files for ${character}/${state}`);
    return null;
  }
  
  // Use the first audio file in the folder
  const audioFile = stateData.audio[0];
  return `../assets/characters/${charLower}/states/${stateLower}/audio/${audioFile}`;
}

/**
 * Assign seats to characters based on order of first appearance.
 * First character to speak → 'left' seat (first)
 * Second character to speak → 'right' seat (second)
 * 
 * @param {Array} events - Parsed events
 * @returns {Object} - { first, second, seats: { characterName: 'left'|'right' } }
 */
function assignSeats(events) {
  const seats = {};
  let first = null;
  let second = null;
  
  for (const event of events) {
    if (event.type === 'text' || event.type === 'pause') {
      const char = event.character;
      if (char && !seats[char]) {
        if (!first) {
          first = char;
          seats[char] = 'left';
        } else if (!second) {
          second = char;
          seats[char] = 'right';
          break;  // We have both, stop scanning
        }
      }
    }
  }
  
  return { first, second, seats };
}

/**
 * Generate a timeline from parsed events.
 * 
 * @param {Object} parsed - Output from parser { seed, events }
 * @param {Object} manifest - Asset manifest
 * @param {Object} audioManager - Audio manager instance (for getting durations)
 * @returns {Object} - Timeline with enriched events and scene info
 */
export async function generateTimeline(parsed, manifest, audioManager) {
  const { seed, events } = parsed;
  const random = createRandom(seed || 12345);
  
  // Assign seats based on order of appearance
  const { first, second, seats } = assignSeats(events);
  
  // First pass: collect all audio paths we need to load
  const audioPaths = new Set();
  for (const event of events) {
    if (event.type === 'text') {
      const path = resolveAudioPath(event.character, event.state || 'neutral', manifest);
      if (path) audioPaths.add(path);
    }
  }
  
  // Preload all audio
  await audioManager.preloadAll([...audioPaths]);
  
  // Second pass: generate timeline with timings
  let currentTime = 0;
  let lastSpeaker = null;
  let lastState = null;
  const timeline = [];
  const cameraTrack = [];
  
  // Add initial camera state (subtle shake by default)
  cameraTrack.push({
    time: 0,
    preset: 'reset',  // Reset ensures default shake is on
    lineDuration: 1000,
  });
  
  for (const event of events) {
    const entry = { ...event };
    
    switch (event.type) {
      case 'text': {
        const eventState = event.state || 'neutral';
        
        // Add gap if speaker or state changed
        if (lastSpeaker !== null && lastSpeaker !== event.character) {
          // Different speaker
          currentTime += config.speakerGapMs;
        } else if (lastSpeaker === event.character && lastState !== null && lastState !== eventState) {
          // Same speaker, different state
          currentTime += config.stateChangeGapMs;
        }
        
        lastSpeaker = event.character;
        lastState = eventState;
        
        // Compute target duration from text length
        const targetDuration = estimateDuration(event.text);
        
        // Resolve audio path
        entry.audioPath = resolveAudioPath(event.character, event.state || 'neutral', manifest);
        
        // Select phrases that fit within target duration
        if (entry.audioPath) {
          const phrases = audioManager.getPhrases(entry.audioPath);
          const targetSeconds = targetDuration / 1000;
          entry.selectedPhrases = selectPhrases(phrases, targetSeconds, random);
          
          // Actual duration is the sum of selected phrases
          // This may be shorter than target (we don't exceed) or slightly longer (shortest phrase fallback)
          const actualDuration = entry.selectedPhrases.reduce((sum, p) => sum + p.duration, 0);
          entry.duration = actualDuration * 1000; // Convert back to ms
          entry.audioDuration = actualDuration;
        } else {
          entry.selectedPhrases = [];
          entry.duration = targetDuration;
        }
        
        // Video offset: random 0-1 value that will be used to pick a start point
        // Actual start = videoOffset * (videoDuration - eventDuration)
        // This is seeded, so same script = same video segments every time
        entry.videoOffset = random.next();
        
        break;
      }
      
      case 'pause': {
        // Use explicit duration if provided, otherwise default
        entry.duration = event.duration || config.pauseDurationMs;
        // Video offset for pause events too (seeded random)
        entry.videoOffset = random.next();
        break;
      }
      
      case 'location': {
        // Location changes can have configurable duration
        entry.duration = config.locationDurationMs;
        lastSpeaker = null; // Reset context on location change
        lastState = null;
        break;
      }
      
      case 'camera': {
        // Camera events don't have duration - they're keyframes on a parallel track
        // Find the next text event to get line duration (for 'slow-zoom' preset)
        let lineDuration = 1000;  // Default
        for (let i = events.indexOf(event) + 1; i < events.length; i++) {
          if (events[i].type === 'text') {
            lineDuration = estimateDuration(events[i].text);
            break;
          }
        }
        
        cameraTrack.push({
          time: currentTime,
          preset: event.preset,
          lineDuration,
        });
        
        // Camera events don't add to timeline - skip to next event
        continue;
      }
      
      default: {
        // Unknown event types are instant
        entry.duration = 0;
      }
    }
    
    // Set timing
    entry.startTime = currentTime;
    entry.endTime = currentTime + entry.duration;
    currentTime = entry.endTime;
    
    timeline.push(entry);
  }
  
  return {
    seed: seed || 12345,
    totalDuration: currentTime,
    events: timeline,
    cameraTrack,       // Camera keyframes for cinematic effects
    
    // Scene info for shot composition
    scene: {
      first,           // First character to appear (static)
      second,          // Second character to appear (static)
      seats,           // { characterName: 'left'|'right' }
    },
  };
}

