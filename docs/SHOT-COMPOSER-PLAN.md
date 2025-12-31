# Shot Composer Plan

> Visual editor for creating and editing shot configurations.

## What Is It?

A tool to visually compose shots instead of manually writing JS config objects. Think minimal Photoshop for shot layout.

---

## Navigation

Shot Composer is a **tab** in Studio, alongside Previewer:

```
┌─────────────────────────────────────────────────────────┐
│  [ Previewer ]  [ Shot Composer ]                       │
├─────────────────────────────────────────────────────────┤
│                                                         │
│                    (tab content)                        │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## Two Views

### 1. Shot Grid (default view)

All shots displayed as a grid of visual thumbnails:

```
┌─────────────────────────────────────────────────────────┐
│  [ Previewer ]  [ Shot Composer ]                       │
├─────────────────────────────────────────────────────────┤
│                                                         │
│   ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐   │
│   │         │  │         │  │         │  │    +    │   │
│   │   OTS   │  │Two-Shot │  │ Single  │  │   New   │   │
│   │         │  │         │  │         │  │         │   │
│   └─────────┘  └─────────┘  └─────────┘  └─────────┘   │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

Each thumbnail shows:
- Shot name
- Visual preview of character positions (using placeholder assets)

Click a thumbnail → opens Editor view.

### 2. Shot Editor (after clicking a shot)

Full editing interface:

```
┌─────────────────────────────────────────────────────────┐
│  [← Back to Grid]                       [Copy Config]   │
├────────────────────────────┬────────────────────────────┤
│                            │  SPEAKER                   │
│                            │  ─────────────────────     │
│      Canvas Preview        │  X: [=====|====] 0.70      │
│         (large)            │  Y: [=====|====] 0.50      │
│                            │  Scale: [===|=====] 1.0    │
│   ← drag characters →      │  Blur:  [|=========] 0     │
│                            │  Layer: [2 ▼]              │
│                            │  Flip:  [  ] ☐             │
│                            │                            │
│                            │  LISTENER                  │
│                            │  ─────────────────────     │
│                            │  X: [==|=======] 0.20      │
│                            │  Y: [=====|====] 0.60      │
│                            │  Scale: [=====|===] 1.3    │
│                            │  Blur:  [====|====] 10     │
│                            │  Layer: [1 ▼]              │
│                            │  Flip:  [  ] ☐             │
├────────────────────────────┴────────────────────────────┤
│  // Generated config (always visible)                   │
│  export const ots = {                                   │
│    name: 'Over the Shoulder',                           │
│    slots: { speaker: {...}, listener: {...} }           │
│  };                                                     │
└─────────────────────────────────────────────────────────┘
```

---

## Placeholder Assets

For the visual previews, we need placeholder character images. These are configured in:

**`studio/utils/config.js`** (add to existing config):

```javascript
export const COMPOSER_CONFIG = {
  // Default placeholder images for Shot Composer
  placeholders: {
    speaker: '/assets/characters/preet/states/neutral/video/front-34.webm',
    listener: '/assets/characters/parth/states/neutral/video/front-34.webm',
  },
  // Or use static images if we add them:
  // placeholders: {
  //   speaker: '/assets/placeholders/person-a.png',
  //   listener: '/assets/placeholders/person-b.png',
  // },
};
```

The composer extracts the first frame from videos (or uses static PNGs if provided).

---

## Features

### MVP

- [ ] **Tab navigation** — Switch between Previewer and Composer
- [ ] **Shot grid** — Visual thumbnails of all shots
- [ ] **Shot editor** — Click thumbnail to open
- [ ] **Canvas preview** — Large preview with placeholder characters
- [ ] **Drag to position** — Click and drag characters on canvas
- [ ] **Property panel** — Sliders/inputs for:
  - Position X (0-1, normalized)
  - Position Y (0-1, normalized)
  - Scale (0.5 - 2.0)
  - Blur (0 - 20px)
  - Layer order (0, 1, 2)
  - Flip toggle
- [ ] **Config output** — Always visible, shows generated JS
- [ ] **Copy button** — Copies config to clipboard

### Not in MVP

- Background selection
- More than 2 character slots
- Direct file saving (copy-paste workflow instead)
- Undo/redo
- Creating new shots (edit existing only)

---

## Copy-Paste Workflow

The Shot Composer will **NOT** write files directly.

Instead:
1. Edit visually in the Composer
2. See generated config in the output panel
3. Click "Copy Config"
4. Manually paste into `shots/yourshot.js`

This keeps it simple—no file system permissions, no accidental overwrites.

---

## File Structure

```
studio/src/
├── App.jsx                  # Tab routing
├── components/
│   └── TabNav.jsx           # Tab navigation component
│
├── previewer/
│   └── Previewer.jsx        # (existing)
│
└── composer/                # NEW
    ├── Composer.jsx         # Main view (grid or editor)
    ├── ShotGrid.jsx         # Grid of shot thumbnails
    ├── ShotThumbnail.jsx    # Individual thumbnail card
    ├── ShotEditor.jsx       # Full editor view
    ├── EditorCanvas.jsx     # Large canvas with draggable chars
    ├── PropertyPanel.jsx    # Sidebar with sliders
    ├── ConfigOutput.jsx     # Code output panel
    └── useComposerState.js  # State management
```

---

## Dependencies

Add to `studio/package.json`:

```json
{
  "dependencies": {
    "@dnd-kit/core": "^6.x"
  }
}
```

**Why @dnd-kit?**
- Lightweight (~15KB)
- Designed specifically for drag-and-drop
- Works well with React
- No extra animation library needed

---

## State Shape

```javascript
{
  // Current view
  view: 'grid' | 'editor',
  
  // Which shot is being edited (null in grid view)
  editingShot: 'ots' | 'two-shot' | null,
  
  // Edited values (starts as copy of shot config)
  editedSlots: {
    speaker: { x: 0.7, y: 0.5, scale: 1.0, blur: 0, layer: 2, flip: false },
    listener: { x: 0.2, y: 0.6, scale: 1.3, blur: 10, layer: 1, flip: false }
  }
}
```

---

## Implementation Steps

### Step 1: Tab Navigation
- [ ] Create `TabNav.jsx` component
- [ ] Update `App.jsx` with conditional rendering
- [ ] Previewer and Composer as peer tabs
- [ ] Style tabs to match existing UI

### Step 2: Shot Grid
- [ ] Create `Composer.jsx` shell
- [ ] Create `ShotGrid.jsx`
- [ ] Load shot configs from `shots/index.js`
- [ ] Create `ShotThumbnail.jsx` with mini canvas preview
- [ ] Extract first frame from placeholder videos

### Step 3: Shot Editor Shell
- [ ] Create `ShotEditor.jsx`
- [ ] "Back to Grid" navigation
- [ ] Layout: canvas left, property panel right, config below

### Step 4: Editor Canvas
- [ ] Create `EditorCanvas.jsx`
- [ ] Draw placeholder characters at positions
- [ ] Install `@dnd-kit/core`
- [ ] Make characters draggable
- [ ] Convert pixel drag to normalized 0-1 coordinates

### Step 5: Property Panel
- [ ] Create `PropertyPanel.jsx`
- [ ] Sliders for X, Y, Scale, Blur
- [ ] Dropdown for Layer
- [ ] Checkbox for Flip
- [ ] Two-way sync with canvas

### Step 6: Config Output
- [ ] Create `ConfigOutput.jsx`
- [ ] Generate JS code from state
- [ ] "Copy Config" button with clipboard API
- [ ] Success feedback on copy

### Step 7: Polish
- [ ] Style to match Previewer aesthetic
- [ ] Hover states, transitions
- [ ] Test with all existing shots

---

## Success Criteria

Done when:
- [ ] Can switch between Previewer and Composer tabs
- [ ] Grid shows all shots with visual thumbnails
- [ ] Clicking thumbnail opens editor
- [ ] Can drag characters to new positions on canvas
- [ ] Sliders update canvas in real-time
- [ ] Config output updates live as you edit
- [ ] Copy button works
- [ ] Pasting into `shots/x.js` creates working shot

---

## Open Questions

1. **Mirroring** — OTS mirrors based on speaker seat. Show toggle for both states?
2. **Backgrounds** — Show a background in preview? Which one?
3. **New shots** — Add "New Shot" card to grid for creating from scratch?

These can be decided during implementation.
