# Foreigners Studio

The main browser application for previewing and composing Foreigners episodes.

## Usage

From the project root:

```bash
python3 -m http.server 8001
```

Then open: http://localhost:8001/studio/

## Structure

```
studio/
├── index.html              # Main HTML
├── main.js                 # App entry point, UI logic
├── styles/
│   └── main.css            # All styles
├── core/                   # Engine components
│   ├── canvas-renderer.js  # Visual rendering (1920x1080 canvas)
│   ├── audio-manager.js    # Web Audio API, energy analysis
│   ├── video-manager.js    # Video loading and caching
│   └── timeline-generator.js # Timing computation from parsed events
└── utils/
    ├── config.js           # Timing/duration settings
    └── seeded-random-utility.js # Deterministic random
```

## Features

### Previewer (current)
- Load and play .episode scripts
- Canvas rendering with characters, backgrounds, subtitles
- Audio playback with energy-based natural cuts
- Video playback with seeded random segments
- Debug panels (waveform, timing info)

### Shot Composer (future)
- Visual editor for shot type configurations
- Drag-and-drop character/background positioning
- Real-time preview of shot compositions

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Space | Play/Pause |
| ← / → | Previous/Next event |
| ↑ / ↓ | Toggle details drawer |
| \ or / | Toggle debug panels |
| F | Fullscreen |
| Esc | Close drawer |
