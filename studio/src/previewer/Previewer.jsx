import { useState, useEffect, useRef, useCallback } from 'react';
import { parse } from '../../../tools/parser/parser.js';
import { createAudioManager } from '../../core/audio-manager.js';
import { createVideoManager } from '../../core/video-manager.js';
import { createCameraManager } from '../../core/camera.js';
import { generateTimeline } from '../../core/timeline-generator.js';
import { createRenderer } from '../../core/canvas-renderer.js';
import { config } from '../../utils/config.js';
import { ots } from '../../../shots/index.js';

// LocalStorage keys
const STORAGE_EPISODE = 'foreigners_lastEpisode';
const STORAGE_EVENT = 'foreigners_lastEvent';
const STORAGE_PREVIEW_WIDTH = 'foreigners_previewWidth';

const OVERLAY_HIDE_DELAY = 400;

export function Previewer() {
  // Refs
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const rendererRef = useRef(null);
  const audioManagerRef = useRef(null);
  const videoManagerRef = useRef(null);
  const cameraManagerRef = useRef(null);
  const overlayTimeoutRef = useRef(null);
  const animationFrameRef = useRef(null);
  const playbackStartTimeRef = useRef(0);
  const playbackStartOffsetRef = useRef(0);
  const drawerRef = useRef(null);
  const waveformCanvasRef = useRef(null);
  const waveformPlayheadRef = useRef(null);
  const waveformAudioInfoRef = useRef(null);
  const waveformPlayheadAnimIdRef = useRef(null);
  
  // State
  const [manifest, setManifest] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [selectedEpisode, setSelectedEpisode] = useState('');
  const [timeline, setTimeline] = useState(null);
  const [currentEventIndex, setCurrentEventIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [currentScript, setCurrentScript] = useState('');
  const [showOverlay, setShowOverlay] = useState(true);
  const [showDebug, setShowDebug] = useState(false);
  const [debugInfo, setDebugInfo] = useState({ location: null, character: null, state: null });
  const [previewWidth, setPreviewWidth] = useState(() => {
    // Restore saved preview size on initial load
    const savedWidth = localStorage.getItem(STORAGE_PREVIEW_WIDTH);
    if (savedWidth) {
      const width = parseInt(savedWidth, 10);
      if (width >= 400 && width <= window.innerWidth - 64) {
        return width;
      }
    }
    return 900;
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('script');
  const [drawerHeight, setDrawerHeight] = useState(300);
  
  // Loading state
  const [isLoading, setIsLoading] = useState(false);
  const [loadingAsset, setLoadingAsset] = useState('');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingCount, setLoadingCount] = useState('');
  
  // Waveform debug state
  const [waveformStats, setWaveformStats] = useState({
    energyCount: '—',
    audioStart: '—',
    audioEnd: '—',
    audioDuration: '—',
    fadeDuration: '—'
  });
  
  // Playback state for progress display
  const [progressPercent, setProgressPercent] = useState(0);
  const [timeDisplay, setTimeDisplay] = useState('0:00 / 0:00');
  const [eventDisplay, setEventDisplay] = useState('— / —');

  // Current location backgrounds
  const locationBackgroundsRef = useRef({ left: null, right: null });
  const currentLocationRef = useRef(null);

  // For playback control
  const isPlayingRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const currentEventIndexRef = useRef(0);
  const timelineRef = useRef(null);

  // Resize state
  const [isResizing, setIsResizing] = useState(false);
  const resizeStartRef = useRef({ x: 0, width: 0, corner: null });

  // Keep refs in sync with state
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { stopRequestedRef.current = stopRequested; }, [stopRequested]);
  useEffect(() => { currentEventIndexRef.current = currentEventIndex; }, [currentEventIndex]);
  useEffect(() => { timelineRef.current = timeline; }, [timeline]);

  // Initialize
  useEffect(() => {
    // Initialize audio, video, and camera managers
    audioManagerRef.current = createAudioManager();
    videoManagerRef.current = createVideoManager();
    cameraManagerRef.current = createCameraManager();

    // Load manifest
    fetch(`../assets/manifest.json?t=${Date.now()}`)
      .then(res => res.json())
      .then(data => {
        setManifest(data);
        loadEpisodeList();
      })
      .catch(err => console.error('Failed to load manifest:', err));

    // Cleanup
    return () => {
      if (rendererRef.current) {
        rendererRef.current.stopAnimationLoop();
      }
    };
  }, []);

  // Initialize renderer when canvas is ready
  useEffect(() => {
    if (canvasRef.current && !rendererRef.current) {
      rendererRef.current = createRenderer(canvasRef.current);
      resizeCanvas();
      
      rendererRef.current.setState({
        subtitle: 'Select an episode to begin',
        isSubtitleEmpty: true,
      });
    }
  }, [canvasRef.current]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => resizeCanvas();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Resize canvas when preview width changes
  useEffect(() => {
    resizeCanvas();
  }, [previewWidth]);

  // Restore last session - auto-load last episode
  useEffect(() => {
    if (manifest && episodes.length > 0) {
      const lastEpisode = localStorage.getItem(STORAGE_EPISODE);
      if (lastEpisode && episodes.includes(lastEpisode)) {
        setSelectedEpisode(lastEpisode);
        // Auto-load the episode (small delay to let state settle)
        setTimeout(async () => {
          await handleLoadWithRestore(lastEpisode);
        }, 100);
      }
    }
  }, [manifest, episodes]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeydown = (e) => {
      if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          handlePlayPause();
          break;
        case 'ArrowLeft':
          handlePrev();
          break;
        case 'ArrowRight':
          handleNext();
          break;
        case 'ArrowUp':
        case 'ArrowDown':
          e.preventDefault();
          setDrawerOpen(d => !d);
          break;
        case 'Backslash':
        case 'Slash':
          setShowDebug(d => !d);
          break;
        case 'KeyF':
          toggleFullscreen();
          break;
        case 'Escape':
          setDrawerOpen(false);
          break;
      }
    };

    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, [timeline, currentEventIndex]);

  const resizeCanvas = () => {
    if (containerRef.current && rendererRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      rendererRef.current.resize(rect.width, rect.height);
    }
  };

  const loadEpisodeList = async () => {
    const knownEpisodes = ['test.episode', 'first-life.episode', 'the-confession.episode', 'new-years-eve.episode', 'india-trip.episode', 'betterup.episode'];
    const available = [];
    
    for (const filename of knownEpisodes) {
      try {
        const response = await fetch(`../episodes/${filename}`, { method: 'HEAD' });
        if (response.ok) {
          available.push(filename);
        }
      } catch (e) {
        // Skip
      }
    }
    setEpisodes(available);
  };

  const handleLoad = async () => {
    if (!selectedEpisode || !manifest) return;

    setIsLoading(true);
    setLoadingAsset('Parsing script...');
    setLoadingProgress(0);
    setLoadingCount('');

    rendererRef.current?.setState({ subtitle: '', isSubtitleEmpty: true });

    try {
      const response = await fetch(`../episodes/${selectedEpisode}?t=${Date.now()}`);
      if (!response.ok) throw new Error('Episode not found');

      const script = await response.text();
      setCurrentScript(script);

      const parsed = parse(script);
      if (parsed.events.length === 0) {
        rendererRef.current?.setState({ subtitle: 'No events in script', isSubtitleEmpty: true });
        setIsLoading(false);
        return;
      }

      const newTimeline = await generateTimeline(parsed, manifest, audioManagerRef.current);
      setTimeline(newTimeline);
      setCurrentEventIndex(0);
      
      // Set camera track
      cameraManagerRef.current?.setTrack(newTimeline.cameraTrack);

      // Preload assets
      await preloadSceneAssets(newTimeline);

      setIsLoading(false);
      
      // Start render loop (renderer manages which videos play)
      rendererRef.current?.startAnimationLoop();

      // Update display
      updateDisplay(newTimeline, 0);
      updateProgress(newTimeline, 0);

      // Save to localStorage
      localStorage.setItem(STORAGE_EPISODE, selectedEpisode);
      localStorage.setItem(STORAGE_EVENT, '0');

    } catch (e) {
      console.error('Failed to load episode:', e);
      setIsLoading(false);
      rendererRef.current?.setState({ subtitle: 'Error: ' + e.message, isSubtitleEmpty: true });
    }
  };

  // Auto-load with restore to last event position
  const handleLoadWithRestore = async (episodeName) => {
    if (!episodeName || !manifest) return;

    setIsLoading(true);
    setLoadingAsset('Parsing script...');
    setLoadingProgress(0);
    setLoadingCount('');

    rendererRef.current?.setState({ subtitle: '', isSubtitleEmpty: true });

    try {
      const response = await fetch(`../episodes/${episodeName}?t=${Date.now()}`);
      if (!response.ok) throw new Error('Episode not found');

      const script = await response.text();
      setCurrentScript(script);

      const parsed = parse(script);
      if (parsed.events.length === 0) {
        rendererRef.current?.setState({ subtitle: 'No events in script', isSubtitleEmpty: true });
        setIsLoading(false);
        return;
      }

      const newTimeline = await generateTimeline(parsed, manifest, audioManagerRef.current);
      setTimeline(newTimeline);
      timelineRef.current = newTimeline;
      
      // Set camera track
      cameraManagerRef.current?.setTrack(newTimeline.cameraTrack);

      // Preload assets
      await preloadSceneAssets(newTimeline);

      setIsLoading(false);
      
      // Start render loop (renderer manages which videos play)
      rendererRef.current?.startAnimationLoop();

      // Restore last event position
      const lastEvent = localStorage.getItem(STORAGE_EVENT);
      let startIndex = 0;
      if (lastEvent) {
        const eventIndex = parseInt(lastEvent, 10);
        if (eventIndex > 0 && eventIndex < newTimeline.events.length) {
          startIndex = eventIndex;
        }
      }

      setCurrentEventIndex(startIndex);
      currentEventIndexRef.current = startIndex;
      updateDisplay(newTimeline, startIndex);
      updateProgress(newTimeline, startIndex);

    } catch (e) {
      console.error('Failed to load episode:', e);
      setIsLoading(false);
      rendererRef.current?.setState({ subtitle: 'Error: ' + e.message, isSubtitleEmpty: true });
    }
  };

  const preloadSceneAssets = async (tl) => {
    const { scene, events } = tl;
    const videoPaths = new Set();

    // Collect states actually used
    const usedStates = new Map();
    for (const event of events) {
      if ((event.type === 'text' || event.type === 'pause') && event.character) {
        const char = event.character.toLowerCase();
        if (!usedStates.has(char)) {
          usedStates.set(char, new Set());
        }
        usedStates.get(char).add(event.state || 'neutral');
      }
    }

    const angles = ['front-34', 'back-34'];

    for (const [charLower, states] of usedStates) {
      const charData = manifest.characters?.[charLower];
      if (!charData) continue;

      for (const stateName of states) {
        const stateData = charData.states?.[stateName];
        if (!stateData?.video?.length) continue;

        for (const angle of angles) {
          const videoFile = stateData.video.find(f => f.includes(angle));
          if (videoFile) {
            videoPaths.add(`../assets/characters/${charLower}/states/${stateName}/video/${videoFile}`);
          }
        }
      }
    }

    if (videoPaths.size > 0) {
      await videoManagerRef.current?.preloadAll([...videoPaths], (loaded, total, currentPath) => {
        const percent = total > 0 ? (loaded / total) * 100 : 0;
        setLoadingProgress(percent);
        setLoadingCount(`${loaded} / ${total} videos`);

        if (currentPath) {
          const filename = currentPath.split('/').pop();
          const state = currentPath.match(/states\/([^/]+)/)?.[1] || '';
          const char = currentPath.match(/characters\/([^/]+)/)?.[1] || '';
          setLoadingAsset(`${char}/${state}/${filename}`);
        } else {
          setLoadingAsset('Done!');
        }
      });
    }

    // Load backgrounds
    const firstLocation = tl.events.find(e => e.type === 'location');
    if (firstLocation) {
      setLoadingAsset(`backgrounds/${firstLocation.location}`);
      setLoadingCount('Loading backgrounds...');
      await loadLocationBackground(firstLocation.location);
    }
  };

  const loadLocationBackground = async (location) => {
    if (!location || !manifest) return;
    if (currentLocationRef.current === location && locationBackgroundsRef.current.left) return;

    currentLocationRef.current = location;
    const locData = manifest.locations?.[location];

    if (!locData?.backgrounds?.length) {
      console.warn(`No backgrounds for location: ${location}`);
      locationBackgroundsRef.current = { left: null, right: null };
      return;
    }

    const loadBg = async (side) => {
      const bgFile = locData.backgrounds.find(f => f.includes(side));
      if (!bgFile) return null;

      const bgPath = `../assets/locations/${location}/backgrounds/${bgFile}`;
      const isVideo = /\.(webm|mp4|mov)$/i.test(bgFile);

      try {
        if (isVideo) {
          return { type: 'video', data: await videoManagerRef.current?.load(bgPath) };
        } else {
          const img = new Image();
          img.src = bgPath;
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error(`Failed to load: ${bgPath}`));
            setTimeout(() => reject(new Error(`Timeout loading: ${bgPath}`)), 5000);
          });
          return { type: 'image', data: img };
        }
      } catch (err) {
        console.warn(`Background load failed for ${side}:`, err);
        return null;
      }
    };

    const [left, right] = await Promise.all([loadBg('left'), loadBg('right')]);
    locationBackgroundsRef.current = { left, right };
    rendererRef.current?.setBackgrounds(left, right);
  };

  const updateDisplay = (tl = timeline, idx = currentEventIndex) => {
    if (!tl || idx >= tl.events.length) {
      rendererRef.current?.setState({
        location: null,
        speaker: null,
        subtitle: 'End of episode',
        isSubtitleEmpty: true,
      });
      return;
    }

    const event = tl.events[idx];
    const { scene } = tl;

    // Find current location
    let locationName = null;
    for (let i = idx; i >= 0; i--) {
      if (tl.events[i].type === 'location') {
        locationName = tl.events[i].location;
        break;
      }
    }

    // Determine speaker and listener
    const speaker = event.character || null;
    const listener = speaker
      ? (speaker === scene.first ? scene.second : scene.first)
      : null;

    // Find listener's current state
    let listenerState = 'neutral';
    if (listener) {
      for (let i = idx; i >= 0; i--) {
        const e = tl.events[i];
        if (e.character === listener && e.state) {
          listenerState = e.state;
          break;
        }
      }
    }

    const baseState = {
      location: locationName,
      scene: scene,
      shot: ots,
      videoManager: videoManagerRef.current,
    };

    switch (event.type) {
      case 'text':
        rendererRef.current?.setState({
          ...baseState,
          speaker: speaker,
          speakerState: event.state || 'neutral',
          listener: listener,
          listenerState: listenerState,
          subtitle: event.text,
          isSubtitleEmpty: false,
          freezeCharacters: false,
        });
        setDebugInfo({ location: locationName, character: event.character, state: event.state });
        break;
      case 'pause':
        rendererRef.current?.setState({
          ...baseState,
          speaker: event.character || null,
          speakerState: event.state || 'neutral',
          listener: listener,
          listenerState: listenerState,
          subtitle: '...',
          isSubtitleEmpty: false,
          freezeCharacters: true,  // Show first frame during pause
        });
        setDebugInfo({ location: locationName, character: event.character, state: event.state });
        break;
      case 'location':
        loadLocationBackground(locationName);
        rendererRef.current?.setState({
          ...baseState,
          speaker: null,
          listener: null,
          subtitle: null,
          isSubtitleEmpty: true,
          freezeCharacters: false,
        });
        setDebugInfo({ location: locationName, character: null, state: null });
        break;
      default:
        rendererRef.current?.setState({
          ...baseState,
          speaker: null,
          listener: null,
          subtitle: '',
          isSubtitleEmpty: true,
          freezeCharacters: false,
        });
        setDebugInfo({ location: locationName, character: null, state: null });
    }
  };

  const updateProgress = (tl = timeline, idx = currentEventIndex, currentTime = null) => {
    if (!tl) {
      setProgressPercent(0);
      setTimeDisplay('0:00 / 0:00');
      setEventDisplay('— / —');
      return;
    }

    const event = tl.events[idx];
    const time = currentTime !== null ? currentTime : (event ? event.startTime : 0);
    const progress = (time / tl.totalDuration) * 100;
    setProgressPercent(Math.min(100, progress));
    setTimeDisplay(`${formatTime(time)} / ${formatTime(tl.totalDuration)}`);
    setEventDisplay(`${idx + 1} / ${tl.events.length}`);
  };

  const formatTime = (ms) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const handlePlayPause = () => {
    if (isPlayingRef.current) {
      // Pause
      stopRequestedRef.current = true;
      setStopRequested(true);
      audioManagerRef.current?.stop();
      audioManagerRef.current?.pause();
      // Videos are now managed by the renderer - it only plays what's visible
      stopWaveformPlayhead();
      setIsPlaying(false);
      setShowOverlay(true);
    } else {
      // Play
      audioManagerRef.current?.resume();
      // Videos are now managed by the renderer - it only plays what's visible
      play();
    }
  };

  const play = async () => {
    const tl = timelineRef.current;
    if (!tl || tl.events.length === 0) return;
    if (isPlayingRef.current) return;

    setIsPlaying(true);
    isPlayingRef.current = true;
    setStopRequested(false);
    stopRequestedRef.current = false;

    // Hide overlay after delay
    overlayTimeoutRef.current = setTimeout(() => setShowOverlay(false), OVERLAY_HIDE_DELAY);

    for (let i = currentEventIndexRef.current; i < tl.events.length; i++) {
      if (stopRequestedRef.current) break;

      setCurrentEventIndex(i);
      currentEventIndexRef.current = i;
      const event = tl.events[i];

      // Wait for gap
      if (i > 0) {
        const prevEvent = tl.events[i - 1];
        const gap = event.startTime - prevEvent.endTime;
        if (gap > 0) {
          await sleep(gap);
          if (stopRequestedRef.current) break;
        }
      }

      updateDisplay(tl, i);

      // Start progress animation
      if (event.duration > 0) {
        startProgressAnimation(event.startTime, event.duration, tl);
      } else {
        updateProgress(tl, i, event.startTime);
      }

      // Handle event
      if (event.type === 'text' && event.audioPath && event.selectedPhrases?.length > 0) {
        // Skip debug waveform for now (phrase-based playback)
        if (showDebug) {
          clearDebugWaveform();
        }
        try {
          await audioManagerRef.current?.playPhraseSequence(event.audioPath, event.selectedPhrases);
        } catch (e) {
          console.error('Audio error:', e);
          await sleep(event.duration);
        }
      } else if (event.duration > 0) {
        if (showDebug) {
          clearDebugWaveform();
        }
        await sleep(event.duration);
      }

      stopProgressAnimation();
    }

    setIsPlaying(false);
    isPlayingRef.current = false;
    setShowOverlay(true);

    if (!stopRequestedRef.current) {
      // Finished - reset
      setCurrentEventIndex(0);
      currentEventIndexRef.current = 0;
      updateDisplay(tl, 0);
      updateProgress(tl, 0);
    }
  };

  const startProgressAnimation = (eventStartTime, eventDuration, tl) => {
    playbackStartTimeRef.current = performance.now();
    playbackStartOffsetRef.current = eventStartTime;

    const animate = () => {
      if (!isPlayingRef.current || stopRequestedRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        return;
      }

      const elapsed = performance.now() - playbackStartTimeRef.current;
      const currentTime = playbackStartOffsetRef.current + elapsed;
      updateProgress(tl, currentEventIndexRef.current, currentTime);
      
      // Update camera state based on current playback time
      if (cameraManagerRef.current && rendererRef.current) {
        const cameraState = cameraManagerRef.current.getState(currentTime);
        rendererRef.current.setState({ camera: cameraState });
      }

      if (elapsed < eventDuration) {
        animationFrameRef.current = requestAnimationFrame(animate);
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);
  };

  const stopProgressAnimation = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  };

  const handlePrev = () => {
    if (!timeline) return;
    for (let i = currentEventIndex - 1; i >= 0; i--) {
      if (timeline.events[i].type === 'text') {
        jumpToEvent(i);
        break;
      }
    }
  };

  const handleNext = () => {
    if (!timeline) return;
    for (let i = currentEventIndex + 1; i < timeline.events.length; i++) {
      if (timeline.events[i].type === 'text') {
        jumpToEvent(i);
        break;
      }
    }
  };

  const jumpToEvent = (index) => {
    if (isPlayingRef.current) {
      stopRequestedRef.current = true;
      setStopRequested(true);
    }
    setCurrentEventIndex(index);
    currentEventIndexRef.current = index;
    localStorage.setItem(STORAGE_EVENT, String(index));
    updateDisplay(timeline, index);
    updateProgress(timeline, index);
    
    // Seek camera to this point in time
    if (timeline && cameraManagerRef.current) {
      const event = timeline.events[index];
      if (event) {
        cameraManagerRef.current.seekTo(event.startTime);
        const cameraState = cameraManagerRef.current.getState(event.startTime);
        rendererRef.current?.setState({ camera: cameraState });
      }
    }
    
    // Clear debug waveform (phrase-based playback doesn't support waveform viz yet)
    if (showDebug) {
      clearDebugWaveform();
    }
  };

  const handleProgressClick = (e) => {
    if (!timeline) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickPercent = clickX / rect.width;
    const clickTime = clickPercent * timeline.totalDuration;

    for (let i = timeline.events.length - 1; i >= 0; i--) {
      if (timeline.events[i].startTime <= clickTime) {
        jumpToEvent(i);
        break;
      }
    }
  };

  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  // Overlay visibility handlers
  const handleMouseMove = () => {
    clearTimeout(overlayTimeoutRef.current);
    setShowOverlay(true);
    if (isPlayingRef.current) {
      overlayTimeoutRef.current = setTimeout(() => setShowOverlay(false), OVERLAY_HIDE_DELAY);
    }
  };

  const handleMouseLeave = () => {
    clearTimeout(overlayTimeoutRef.current);
    if (isPlayingRef.current) {
      overlayTimeoutRef.current = setTimeout(() => setShowOverlay(false), 150);
    }
  };

  const handleCanvasClick = (e) => {
    if (e.target === canvasRef.current) {
      handlePlayPause();
    }
  };

  // Fullscreen
  const toggleFullscreen = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } else if (containerRef.current) {
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen();
      } else if (containerRef.current.webkitRequestFullscreen) {
        containerRef.current.webkitRequestFullscreen();
      }
    }
  };

  // Preview resize handlers
  const startPreviewResize = (e, corner) => {
    e.preventDefault();
    e.stopPropagation();
    resizeStartRef.current = { x: e.clientX, width: previewWidth, corner };
    setIsResizing(true);
    
    const handleMouseMove = (e) => {
      let deltaX = e.clientX - resizeStartRef.current.x;
      if (corner === 'nw' || corner === 'sw') {
        deltaX = -deltaX;
      }
      const newWidth = Math.min(Math.max(400, resizeStartRef.current.width + deltaX * 2), window.innerWidth - 64);
      
      // Update both state and directly set the container width for immediate feedback
      setPreviewWidth(newWidth);
      if (containerRef.current) {
        containerRef.current.style.width = newWidth + 'px';
        // Resize canvas immediately
        resizeCanvas();
      }
    };
    
    const handleMouseUp = () => {
      setIsResizing(false);
      // Save the actual current width from the container
      if (containerRef.current) {
        localStorage.setItem(STORAGE_PREVIEW_WIDTH, String(containerRef.current.offsetWidth));
      }
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // Drawer resize
  const startDrawerResize = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = drawerHeight;
    
    const handleMouseMove = (e) => {
      const delta = startY - e.clientY;
      const newHeight = Math.min(Math.max(150, startHeight + delta), window.innerHeight - 100);
      setDrawerHeight(newHeight);
    };
    
    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // Waveform drawing
  const drawDebugWaveform = (audioPath, startTime, duration) => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !audioManagerRef.current) return;
    
    const buffer = audioManagerRef.current.getBuffer(audioPath);
    if (!buffer) {
      clearDebugWaveform();
      return;
    }
    
    const lowPoints = audioManagerRef.current.getLowEnergyPoints(audioPath);
    const totalDuration = buffer.duration;
    const samples = buffer.getChannelData(0);
    const sampleRate = buffer.sampleRate;
    
    // Calculate zoomed view range
    const padding = duration * 0.2;
    const viewStart = Math.max(0, startTime - padding);
    const viewEnd = Math.min(totalDuration, startTime + duration + padding);
    const viewDuration = viewEnd - viewStart;
    
    // Store info for playhead animation
    stopWaveformPlayhead();
    waveformAudioInfoRef.current = {
      totalDuration,
      startTime,
      audioDuration: duration,
      viewStart,
      viewDuration,
      startedAt: null
    };
    
    // Update stats
    setWaveformStats({
      energyCount: lowPoints.length,
      audioStart: startTime.toFixed(3) + 's',
      audioEnd: (startTime + duration).toFixed(3) + 's',
      audioDuration: duration.toFixed(3) + 's',
      fadeDuration: config.audioFadeMs + 'ms'
    });
    
    // Set canvas size for HiDPI
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    
    const width = rect.width;
    const height = rect.height;
    const midY = height / 2;
    
    const timeToX = (t) => ((t - viewStart) / viewDuration) * width;
    
    // Clear canvas
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);
    
    // Draw play region background
    const regionStartX = timeToX(startTime);
    const regionEndX = timeToX(startTime + duration);
    ctx.fillStyle = 'rgba(59, 130, 246, 0.15)';
    ctx.fillRect(regionStartX, 0, regionEndX - regionStartX, height);
    
    // Draw fade regions
    const fadeDuration = config.audioFadeMs / 1000;
    const fadeWidthPx = (fadeDuration / viewDuration) * width;
    
    ctx.fillStyle = 'rgba(251, 191, 36, 0.4)';
    ctx.fillRect(regionStartX, 0, fadeWidthPx, height);
    ctx.fillRect(regionEndX - fadeWidthPx, 0, fadeWidthPx, height);
    
    // Draw waveform
    const viewStartSample = Math.floor(viewStart * sampleRate);
    const viewEndSample = Math.floor(viewEnd * sampleRate);
    const viewSamples = viewEndSample - viewStartSample;
    const samplesPerPixel = Math.max(1, Math.floor(viewSamples / width));
    
    ctx.strokeStyle = '#888';
    ctx.lineWidth = 1;
    ctx.beginPath();
    
    for (let x = 0; x < width; x++) {
      const sampleIndex = viewStartSample + Math.floor((x / width) * viewSamples);
      let min = 0, max = 0;
      for (let i = 0; i < samplesPerPixel && sampleIndex + i < samples.length; i++) {
        const sample = samples[sampleIndex + i];
        if (sample < min) min = sample;
        if (sample > max) max = sample;
      }
      const yMin = midY + min * midY * 0.9;
      const yMax = midY + max * midY * 0.9;
      ctx.moveTo(x, yMin);
      ctx.lineTo(x, yMax);
    }
    ctx.stroke();
    
    // Draw low-energy markers
    ctx.fillStyle = '#4ade80';
    for (const point of lowPoints) {
      if (point >= viewStart && point <= viewEnd) {
        const x = timeToX(point);
        ctx.fillRect(x - 0.5, 0, 1, height);
      }
    }
    
    // Draw start/end markers
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(regionStartX, 0);
    ctx.lineTo(regionStartX, height);
    ctx.stroke();
    
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(regionEndX, 0);
    ctx.lineTo(regionEndX, height);
    ctx.stroke();
    
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  const clearDebugWaveform = () => {
    setWaveformStats({
      energyCount: '—',
      audioStart: '—',
      audioEnd: '—',
      audioDuration: '—',
      fadeDuration: '—'
    });
    
    stopWaveformPlayhead();
    waveformAudioInfoRef.current = null;
    
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  const startWaveformPlayhead = () => {
    if (!waveformAudioInfoRef.current || !audioManagerRef.current) return;
    
    waveformAudioInfoRef.current.startedAt = audioManagerRef.current.context.currentTime;
    if (waveformPlayheadRef.current) {
      waveformPlayheadRef.current.classList.add('visible');
    }
    
    const updatePlayhead = () => {
      if (!waveformAudioInfoRef.current) {
        stopWaveformPlayhead();
        return;
      }
      
      const elapsed = audioManagerRef.current.context.currentTime - waveformAudioInfoRef.current.startedAt;
      const currentPos = waveformAudioInfoRef.current.startTime + elapsed;
      
      const { viewStart, viewDuration } = waveformAudioInfoRef.current;
      const progress = (currentPos - viewStart) / viewDuration;
      if (waveformPlayheadRef.current) {
        waveformPlayheadRef.current.style.left = `${progress * 100}%`;
      }
      
      if (elapsed >= waveformAudioInfoRef.current.audioDuration) {
        stopWaveformPlayhead();
        return;
      }
      
      waveformPlayheadAnimIdRef.current = requestAnimationFrame(updatePlayhead);
    };
    
    updatePlayhead();
  };

  const stopWaveformPlayhead = () => {
    if (waveformPlayheadAnimIdRef.current) {
      cancelAnimationFrame(waveformPlayheadAnimIdRef.current);
      waveformPlayheadAnimIdRef.current = null;
    }
    if (waveformPlayheadRef.current) {
      waveformPlayheadRef.current.classList.remove('visible');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header>
        <div className="episode-select">
          <select
            value={selectedEpisode}
            onChange={(e) => setSelectedEpisode(e.target.value)}
          >
            <option value="">Select episode...</option>
            {episodes.map(ep => (
              <option key={ep} value={ep}>{ep.replace('.episode', '')}</option>
            ))}
          </select>
          <button
            className="load-btn"
            onClick={handleLoad}
            disabled={!selectedEpisode}
          >
            Load
          </button>
        </div>
      </header>

      <main>
        <button className="debug-toggle" onClick={() => setShowDebug(d => !d)}>
          DEBUG
        </button>

        {/* Debug Bar */}
        <div className={`debug-bar ${showDebug ? 'visible' : ''}`}>
          <span><span className="label">LOC:</span> <span className="value">{debugInfo.location || '—'}</span></span>
          <span><span className="label">CHAR:</span> <span className="value">{debugInfo.character || '—'}</span></span>
          <span><span className="label">STATE:</span> <span className="value">{debugInfo.state || '—'}</span></span>
        </div>

        {/* Debug Waveform */}
        <div className={`debug-waveform ${showDebug ? 'visible' : ''}`}>
          <div className="debug-waveform-header">
            <span>AUDIO WAVEFORM</span>
            <div className="debug-waveform-stats">
              <span>Points: <span>{waveformStats.energyCount}</span></span>
              <span>Start: <span>{waveformStats.audioStart}</span></span>
              <span>End: <span>{waveformStats.audioEnd}</span></span>
              <span>Dur: <span>{waveformStats.audioDuration}</span></span>
              <span>Fade: <span>{waveformStats.fadeDuration}</span></span>
            </div>
          </div>
          <div className="debug-waveform-canvas-container">
            <canvas ref={waveformCanvasRef} className="debug-waveform-canvas" />
            <div ref={waveformPlayheadRef} className="debug-waveform-playhead" />
          </div>
          <div className="debug-waveform-legend">
            <span className="legend-waveform">Waveform</span>
            <span className="legend-lowenergy">Low Energy</span>
            <span className="legend-playregion">Play Region</span>
            <span className="legend-fade">Fade</span>
            <span className="legend-start">Start</span>
            <span className="legend-end">End</span>
          </div>
        </div>

        {/* Preview Container */}
        <div
          ref={containerRef}
          className="preview-container"
          style={{ width: previewWidth }}
          onMouseMove={handleMouseMove}
          onMouseEnter={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleCanvasClick}
        >
          {/* Resize handles */}
          <div className="resize-handle nw" onMouseDown={(e) => startPreviewResize(e, 'nw')} />
          <div className="resize-handle ne" onMouseDown={(e) => startPreviewResize(e, 'ne')} />
          <div className="resize-handle sw" onMouseDown={(e) => startPreviewResize(e, 'sw')} />
          <div className="resize-handle se" onMouseDown={(e) => startPreviewResize(e, 'se')} />

          <canvas ref={canvasRef} className="preview-canvas" />

          {/* Loading Overlay */}
          <div className={`loading-overlay ${isLoading ? 'visible' : ''}`}>
            <div className="loading-text">Loading assets...</div>
            <div className="loading-asset">{loadingAsset || '—'}</div>
            <div className="loading-progress-container">
              <div className="loading-progress-bar">
                <div className="loading-progress-fill" style={{ width: `${loadingProgress}%` }} />
              </div>
              <div className="loading-count">{loadingCount || '0 / 0'}</div>
            </div>
          </div>

          {/* Overlay Controls */}
          <div className={`overlay ${showOverlay ? '' : 'hidden'}`}>
            <button className="fullscreen-btn" onClick={toggleFullscreen} title="Fullscreen">
              <svg viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
            </button>

            <div className={`transport ${timeline ? 'visible' : ''}`}>
              <button onClick={handlePrev} disabled={!timeline} title="Previous">
                <svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>
              </button>
              <button className="play-btn" onClick={handlePlayPause} disabled={!timeline} title={isPlaying ? 'Pause' : 'Play'}>
                {isPlaying 
                  ? <svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                  : <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                }
              </button>
              <button onClick={handleNext} disabled={!timeline} title="Next">
                <svg viewBox="0 0 24 24"><path d="M16 18h2V6h-2zm-10 0 8.5-6L6 6z"/></svg>
              </button>
            </div>

            <span className="time-display">{timeDisplay}</span>
            <span className="event-display">{eventDisplay}</span>

            <div className="progress-container">
              <div className="progress-track" onClick={handleProgressClick}>
                <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
                <div className="progress-dots">
                  {timeline?.events.map((event, index) => {
                    if (event.type !== 'text' && event.type !== 'pause') return null;
                    const position = (event.startTime / timeline.totalDuration) * 100;
                    return (
                      <div
                        key={index}
                        className={`progress-dot ${event.type === 'text' ? 'text-event' : ''} ${index === currentEventIndex ? 'active' : ''}`}
                        style={{ left: `${position}%` }}
                        onClick={(e) => { e.stopPropagation(); jumpToEvent(index); }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <button className="drawer-toggle" onClick={() => setDrawerOpen(d => !d)}>
          {drawerOpen ? 'Hide Details ↓' : 'Show Details ↑'}
        </button>
      </main>

      {/* Drawer */}
      <div ref={drawerRef} className={`drawer ${drawerOpen ? 'open' : ''}`} style={{ height: drawerHeight }}>
        <div className="drawer-handle" onMouseDown={startDrawerResize} />
        <div className="drawer-header">
          <div className="drawer-tabs">
            <button className={drawerTab === 'script' ? 'active' : ''} onClick={() => setDrawerTab('script')}>Script</button>
            <button className={drawerTab === 'timeline' ? 'active' : ''} onClick={() => setDrawerTab('timeline')}>Timeline</button>
          </div>
          <button className="drawer-close" onClick={() => setDrawerOpen(false)}>×</button>
        </div>
        <div className="drawer-content">
          <pre style={{ display: drawerTab === 'script' ? 'block' : 'none' }}>
            {currentScript || 'Select an episode to view script...'}
          </pre>
          <pre style={{ display: drawerTab === 'timeline' ? 'block' : 'none' }}>
            {timeline ? JSON.stringify(timeline, null, 2) : 'Timeline will appear here...'}
          </pre>
        </div>
      </div>
    </div>
  );
}
