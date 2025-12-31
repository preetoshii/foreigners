# Studio Migration Plan

> Migrating the entire Studio application to React, with Previewer and Shot Composer as tabs.

## Why Migrate?

The Studio is becoming a multi-tool application:
1. **Previewer** — Watch and debug episodes (current functionality)
2. **Shot Composer** — Visual editor for shot configurations (new)
3. **Future tools** — Export, asset browser, etc.

A unified React app gives us:
- Proper routing between tools
- Shared state management
- Consistent UI components
- Better foundation for complex UIs (drag-drop, panels, etc.)

## Why React (Not Svelte or Vanilla)?

We considered options:

| Option | Pros | Cons |
|--------|------|------|
| **Vanilla JS** | No build step, simple | Gets messy fast for complex UIs |
| **Svelte** | Light, fast, less boilerplate | Smaller ecosystem for drag-drop libs |
| **React** | Robust drag-drop (dnd-kit), animation (Framer Motion), huge ecosystem | Build step, more files |

**Decision**: React for the Shot Composer's needs (drag-drop, complex state, animations). The overhead is worth it for the visual editor.

---

## Full Project Structure After Migration

```
foreigners/
├── AGENTS.md
├── .gitignore              # Ignores dumping-ground/, studio/node_modules, studio/dist
├── .vscode/
│   └── settings.json       # Hides clutter in VS Code explorer
│
├── assets/                 # Character/location assets (unchanged)
├── episodes/               # .episode script files (unchanged)
├── shots/                  # Shot configs - STAYS AT PROJECT ROOT
│   ├── README.md
│   ├── index.js
│   └── ots.js
│
├── tools/                  # CLI/build tools - STAYS SEPARATE
│   ├── parser/             # FSL parser (unchanged)
│   └── generate-manifest.js
│
├── docs/                   # Documentation (unchanged)
│
└── studio/                 # THE REACT APP
    ├── index.html          # React entry point
    ├── package.json        # React dependencies
    ├── vite.config.js      # Build config
    ├── .gitignore          # node_modules, dist, .vite
    │
    ├── src/                # React application code
    │   ├── main.jsx
    │   ├── App.jsx
    │   ├── index.css
    │   ├── components/     # Shared components
    │   ├── previewer/      # Previewer tab
    │   ├── composer/       # Shot Composer tab (Phase 2)
    │   └── hooks/          # Shared hooks
    │
    ├── core/               # Vanilla JS engine (UNCHANGED)
    │   ├── canvas-renderer.js
    │   ├── audio-manager.js
    │   ├── video-manager.js
    │   └── timeline-generator.js
    │
    └── utils/              # Vanilla JS utilities (UNCHANGED)
        ├── config.js
        └── seeded-random-utility.js
```

### Key Decisions Captured:

1. **Parser stays in `tools/`** — It's a CLI/build tool, not part of Studio
2. **Shots stay at project root** — They're config files used by the engine, not React components
3. **`core/` and `utils/` stay vanilla** — React imports them, doesn't modify them
4. **React isolated to `studio/src/`** — Build tooling doesn't leak outside

---

## What Stays Vanilla JS

The **core engine** stays pure JavaScript. React will import and use these:

```
studio/core/
├── canvas-renderer.js    # Drawing logic
├── audio-manager.js      # Audio loading/playback
├── video-manager.js      # Video loading/playback
└── timeline-generator.js # Timeline computation

studio/utils/
├── config.js             # Shared config
└── seeded-random-utility.js
```

These are "headless" modules — they don't care about UI. React components call their functions and use their data.

## What Gets Migrated to React

Everything UI-related:
- Loading overlay
- Play/pause controls
- Timeline scrubber
- Event navigation (prev/next)
- Character/shot info display
- Episode file picker
- **All new UI** (Shot Composer, tabs, etc.)

---

## Hiding Clutter (Important!)

React/Vite adds files that feel like bloat. We hide them:

### `.vscode/settings.json` (at project root)

```json
{
  "files.exclude": {
    "studio/node_modules": true,
    "studio/dist": true,
    "studio/.vite": true,
    "studio/package-lock.json": true,
    "studio/vite.config.js": true,
    "studio/eslint.config.js": true
  }
}
```

This hides in VS Code explorer:
- `node_modules/` — dependency hell
- `dist/` — build output
- `.vite/` — cache
- `package-lock.json` — auto-generated
- `vite.config.js` — rarely touched
- `eslint.config.js` — rarely touched

### `.gitignore` (at project root)

```
# Existing
dumping-ground/

# Studio build artifacts
studio/node_modules/
studio/dist/
studio/.vite/
```

### `studio/.gitignore` (inside studio)

```
node_modules/
dist/
.vite/
```

---

## React Folder Structure (Detailed)

```
studio/src/
├── main.jsx                    # React mount: ReactDOM.createRoot(...)
├── App.jsx                     # Root component with router
├── index.css                   # Global styles
│
├── components/                 # Shared UI components
│   ├── Layout.jsx              # App shell (header + tabs + content)
│   ├── TabNav.jsx              # Tab navigation bar
│   ├── LoadingOverlay.jsx      # "Loading assets..." with progress
│   └── Canvas.jsx              # Wrapper around canvas-renderer
│
├── previewer/                  # Previewer tab
│   ├── Previewer.jsx           # Main previewer view
│   ├── Controls.jsx            # Play/pause, prev/next, timeline
│   ├── EventInfo.jsx           # Shows current speaker, text, shot
│   └── usePlayback.js          # Playback state & logic hook
│
├── composer/                   # Shot Composer tab (Phase 2)
│   ├── Composer.jsx            # Main composer view
│   ├── CharacterSlot.jsx       # Draggable character on canvas
│   ├── PropertyPanel.jsx       # Sidebar: scale, blur, position sliders
│   ├── ShotList.jsx            # Dropdown to pick/create shots
│   ├── ConfigOutput.jsx        # Shows generated JS config
│   └── useShotEditor.js        # Editor state hook
│
└── hooks/                      # Shared React hooks
    ├── useAssetLoader.js       # Loading state, progress tracking
    ├── useTimeline.js          # Timeline generation wrapper
    └── useEpisode.js           # Episode file parsing
```

---

## Shot Composer: Copy-Paste Workflow

The Shot Composer will **NOT** write to `shots/*.js` directly.

Instead:
1. Edit visually (drag, resize, adjust blur/scale)
2. See live preview on canvas
3. See generated config code in a panel
4. Click **"Copy Config"** → code copied to clipboard
5. Manually paste into `shots/yourshot.js`

This avoids:
- File system permissions complexity
- Accidental overwrites
- Need for a backend

---

## Migration Strategy

### Phase 1: Scaffold React + Migrate Previewer

1. **Initialize React/Vite** in `studio/`
2. **Preserve** `core/` and `utils/` exactly as-is
3. **Translate** `main.js` logic into React hooks/components
4. **Achieve feature parity** with vanilla Previewer
5. **Delete** old `main.js`, `index.html`, `styles/main.css`

### Phase 2: Add Shot Composer

6. Add tab navigation (react-router)
7. Build Shot Composer as second tab
8. Add drag-drop with `@dnd-kit`
9. Add animations with Framer Motion

### Phase 3: Polish

10. Unified styling / design system
11. Better loading UX
12. Keyboard shortcuts
13. URL-based episode loading

---

## Detailed Migration: main.js → React

Current `main.js` responsibilities mapped to React:

| Responsibility | React Equivalent |
|----------------|------------------|
| DOM element refs | `useRef` hooks |
| State (currentEventIndex, isPlaying) | `useState` hooks |
| Asset loading | `useAssetLoader` custom hook |
| Timeline generation | `useTimeline` custom hook |
| Playback loop | `usePlayback` custom hook |
| Event handlers | Component event props |
| Canvas drawing | `Canvas` component + renderer |

### Example: Playback State

**Before (main.js):**
```javascript
let isPlaying = false;
let currentEventIndex = 0;

function handlePlayPause() {
  isPlaying = !isPlaying;
  if (isPlaying) {
    play();
  } else {
    pause();
  }
}
```

**After (React):**
```jsx
// hooks/usePlayback.js
export function usePlayback(timeline, renderer, audioManager, videoManager) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentEventIndex, setCurrentEventIndex] = useState(0);
  
  const togglePlay = useCallback(() => {
    setIsPlaying(prev => {
      if (!prev) {
        videoManager.resumeAll();
        // start playback...
      } else {
        videoManager.pauseAll();
        audioManager.stop();
      }
      return !prev;
    });
  }, []);
  
  return { isPlaying, currentEventIndex, togglePlay, ... };
}
```

### Example: Canvas Component

```jsx
// components/Canvas.jsx
import { useRef, useEffect } from 'react';
import { createRenderer } from '../../core/canvas-renderer.js';

export function Canvas({ sceneState, videoManager, shots }) {
  const canvasRef = useRef(null);
  const rendererRef = useRef(null);
  
  useEffect(() => {
    if (canvasRef.current && !rendererRef.current) {
      rendererRef.current = createRenderer(canvasRef.current, videoManager, shots);
      rendererRef.current.startAnimationLoop();
    }
    return () => rendererRef.current?.stopAnimationLoop();
  }, []);
  
  useEffect(() => {
    rendererRef.current?.updateScene(sceneState);
  }, [sceneState]);
  
  return <canvas ref={canvasRef} width={1920} height={1080} />;
}
```

---

## Dependencies

### Phase 1 (Previewer migration):
```json
{
  "dependencies": {
    "react": "^18.x",
    "react-dom": "^18.x"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.x",
    "vite": "^5.x"
  }
}
```

### Phase 2 additions (Shot Composer):
```json
{
  "dependencies": {
    "react-router-dom": "^6.x",
    "@dnd-kit/core": "^6.x",
    "@dnd-kit/sortable": "^8.x",
    "framer-motion": "^11.x"
  }
}
```

---

## Vite Configuration

```javascript
// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/studio/',
  build: {
    outDir: 'dist',
  },
  server: {
    port: 5173,
  }
});
```

---

## Development Workflow

### During migration:
```bash
cd studio
npm install
npm run dev
# Open http://localhost:5173/
```

### After migration (production build):
```bash
cd studio
npm run build
# Serve from project root
cd ..
python3 -m http.server 8001
# Open http://localhost:8001/studio/dist/
```

---

## Implementation Steps

### Step 1: Scaffold
- [ ] Run `npm create vite@latest . -- --template react` in `studio/`
- [ ] Remove default Vite files (App.css, assets/, etc.)
- [ ] Create `.vscode/settings.json` for file hiding
- [ ] Update `.gitignore` files
- [ ] Verify build runs with blank App

### Step 2: Canvas + Renderer Integration
- [ ] Create `components/Canvas.jsx`
- [ ] Import `createRenderer` from `../core/canvas-renderer.js`
- [ ] Verify canvas renders a static frame

### Step 3: Asset Loading
- [ ] Create `hooks/useAssetLoader.js`
- [ ] Migrate loading logic from `main.js`
- [ ] Create `components/LoadingOverlay.jsx`
- [ ] Show progress bar during load

### Step 4: Episode Loading
- [ ] Create `hooks/useEpisode.js`
- [ ] Migrate file input handling
- [ ] Migrate timeline generation (calls `timeline-generator.js`)

### Step 5: Playback
- [ ] Create `previewer/usePlayback.js`
- [ ] Migrate play/pause/seek logic
- [ ] Create `previewer/Controls.jsx`
- [ ] Video pause/resume on play/pause

### Step 6: Event Display
- [ ] Create `previewer/EventInfo.jsx`
- [ ] Show current speaker, text, state

### Step 7: Feature Parity Check
- [ ] All previewer features working identically
- [ ] Delete old `main.js`, `index.html`, `styles/main.css`
- [ ] Update `AGENTS.md` with new commands

### Step 8: Tab Navigation (Phase 2 start)
- [ ] Add `react-router-dom`
- [ ] Create `components/Layout.jsx` with tabs
- [ ] Previewer at `/` or `/previewer`
- [ ] Placeholder at `/composer`

---

## Risk Mitigation

1. **Keep old files until parity** — Don't delete `main.js` until React works identically
2. **Incremental commits** — Commit after each step
3. **Core stays untouched** — No changes to `core/` during migration
4. **Test playback thoroughly** — Audio/video sync is the trickiest part

---

## Success Criteria

Migration is complete when:
- [ ] Previewer works identically in React
- [ ] Old `main.js`, `index.html`, `styles/main.css` deleted
- [ ] Tab structure exists (even if only Previewer tab)
- [ ] Build produces working static files
- [ ] `AGENTS.md` updated with new dev commands
- [ ] File hiding configured (`.vscode/settings.json`)

---

## Summary Table

| What | After Migration |
|------|-----------------|
| `studio/core/` | UNCHANGED — vanilla JS engine |
| `studio/utils/` | UNCHANGED — vanilla utilities |
| `studio/main.js` | DELETED → logic in React hooks |
| `studio/index.html` | REPLACED → React entry |
| `studio/styles/` | DELETED → styles in React |
| `studio/src/` | NEW — all React code |
| `tools/parser/` | UNCHANGED — stays in tools |
| `shots/` | UNCHANGED — stays at project root |
