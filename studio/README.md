# Foreigners Studio

The main React application for previewing and composing Foreigners episodes.

## Development

```bash
# Install dependencies (first time only)
cd studio && npm install

# Start dev server with hot reload
npm run dev
# Open: http://localhost:5173/

# Production build
npm run build
```

## Structure

```
studio/
├── index.html              # React entry point
├── package.json            # Dependencies
├── vite.config.js          # Build configuration
├── src/                    # React application
│   ├── main.jsx            # React mount
│   ├── App.jsx             # Root component
│   ├── index.css           # Global styles
│   ├── previewer/          # Previewer tab
│   │   ├── Previewer.jsx   # Main previewer component
│   │   ├── Controls.jsx    # Playback controls
│   │   └── DebugBar.jsx    # Debug info display
│   ├── components/         # Shared components
│   │   └── LoadingOverlay.jsx
│   └── hooks/              # Custom React hooks
│
├── core/                   # Vanilla JS engine (shared)
│   ├── canvas-renderer.js  # Visual rendering (1920x1080 canvas)
│   ├── audio-manager.js    # Web Audio API, energy analysis
│   ├── video-manager.js    # Video loading and caching
│   └── timeline-generator.js # Timing computation
│
└── utils/                  # Vanilla JS utilities
    ├── config.js           # Timing/duration settings
    └── seeded-random-utility.js # Deterministic random
```

## Architecture

- **React (`src/`)** — All UI components and state management
- **Vanilla JS (`core/`, `utils/`)** — Engine logic, shared by React components

React components import and use the vanilla JS engine directly:
```jsx
import { createRenderer } from '../../core/canvas-renderer.js';
```

## Features

### Previewer (current)
- Load and play .episode scripts
- Canvas rendering with characters, backgrounds, subtitles
- Audio playback with energy-based natural cuts
- Video playback with seeded random segments
- Debug panels (timing info)

### Shot Composer (future)
- Visual editor for shot type configurations
- Drag-and-drop character/background positioning
- Real-time preview of shot compositions

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Space | Play/Pause |
| ← / → | Previous/Next event |
| \ or / | Toggle debug panels |
