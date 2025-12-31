/**
 * Video Manager
 * 
 * Manages loading and accessing video elements for character animations
 * and animated backgrounds. Same pattern as audio-manager.js.
 * 
 * Videos are preloaded, cached, and kept looping silently in the background.
 * The renderer grabs frames from them to draw on canvas.
 */

export function createVideoManager() {
  const cache = new Map();  // path -> HTMLVideoElement
  const loadingPromises = new Map();  // path -> Promise (for deduping concurrent loads)
  
  /**
   * Load a video and cache it.
   * Returns a Promise that resolves to the video element.
   * Video will be muted, looping, and ready to play.
   */
  async function load(path) {
    // Return cached if we have it
    if (cache.has(path)) {
      return cache.get(path);
    }
    
    // If already loading, return existing promise (dedupe)
    if (loadingPromises.has(path)) {
      return loadingPromises.get(path);
    }
    
    // Create loading promise
    const loadPromise = new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.src = path;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      
      // Wait for video metadata (faster than loadeddata, which waits for frame)
      video.onloadedmetadata = () => {
        cache.set(path, video);
        loadingPromises.delete(path);
        
        // Start playing (muted, so autoplay should work)
        video.play().catch(err => {
          console.warn(`Video autoplay blocked for ${path}:`, err);
        });
        
        resolve(video);
      };
      
      video.onerror = () => {
        loadingPromises.delete(path);
        reject(new Error(`Failed to load video: ${path}`));
      };
    });
    
    loadingPromises.set(path, loadPromise);
    return loadPromise;
  }
  
  /**
   * Get a cached video element.
   * Returns null if not loaded yet.
   */
  function getVideo(path) {
    return cache.get(path) || null;
  }
  
  /**
   * Check if a video is loaded.
   */
  function isLoaded(path) {
    return cache.has(path);
  }
  
  /**
   * Preload multiple videos with progress tracking.
   * Loads in PARALLEL for speed, reports progress as each completes.
   * @param {string[]} paths - Video paths to load
   * @param {function} onProgress - Callback: (loaded, total, currentPath) => void
   */
  async function preloadAll(paths, onProgress) {
    let loaded = 0;
    const total = paths.length;
    
    if (onProgress) {
      onProgress(0, total, paths[0] || null);
    }
    
    // Load all in parallel, track progress as each completes
    await Promise.all(paths.map(async (path) => {
      await load(path);
      loaded++;
      if (onProgress) {
        onProgress(loaded, total, loaded < total ? paths[loaded] : null);
      }
    }));
  }
  
  /**
   * Get video dimensions (natural width/height).
   * Returns null if video not loaded.
   */
  function getDimensions(path) {
    const video = cache.get(path);
    if (!video) return null;
    return {
      width: video.videoWidth,
      height: video.videoHeight,
    };
  }
  
  /**
   * Pause all cached videos.
   */
  function pauseAll() {
    for (const video of cache.values()) {
      video.pause();
    }
  }
  
  /**
   * Resume all cached videos.
   */
  function resumeAll() {
    for (const video of cache.values()) {
      video.play().catch(() => {});
    }
  }
  
  /**
   * Seek a video to a specific time.
   */
  function seek(path, time) {
    const video = cache.get(path);
    if (video) {
      video.currentTime = time;
    }
  }
  
  /**
   * Get duration of a video.
   * Returns null if not loaded.
   */
  function getDuration(path) {
    const video = cache.get(path);
    if (!video || !video.duration) return null;
    return video.duration;
  }
  
  /**
   * Find a loaded video that matches a pattern.
   * Useful when you don't know the exact extension.
   * @param {string} pattern - Pattern to match (e.g., "parth/states/neutral/video/front-34")
   * @returns {HTMLVideoElement|null} - The video element, or null if not found
   */
  function findVideo(pattern) {
    for (const [path, video] of cache) {
      if (path.includes(pattern)) {
        return video;
      }
    }
    return null;
  }
  
  /**
   * Find the path of a loaded video matching a pattern.
   * @param {string} pattern - Pattern to match
   * @returns {string|null} - The full path, or null if not found
   */
  function findPath(pattern) {
    for (const path of cache.keys()) {
      if (path.includes(pattern)) {
        return path;
      }
    }
    return null;
  }
  
  return {
    load,
    getVideo,
    isLoaded,
    preloadAll,
    getDimensions,
    getDuration,
    pauseAll,
    resumeAll,
    seek,
    findVideo,
    findPath,
  };
}

