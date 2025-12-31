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
      
      // Wait for video to be ready
      video.onloadeddata = () => {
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
   * @param {string[]} paths - Video paths to load
   * @param {function} onProgress - Callback: (loaded, total, currentPath) => void
   * Returns a Promise that resolves when all are loaded.
   */
  async function preloadAll(paths, onProgress) {
    let loaded = 0;
    const total = paths.length;
    
    for (const path of paths) {
      if (onProgress) {
        onProgress(loaded, total, path);
      }
      await load(path);
      loaded++;
    }
    
    if (onProgress) {
      onProgress(total, total, null);
    }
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
  };
}

