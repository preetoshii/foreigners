# Shot Composer Plan

> Visual editor for creating and editing shot configurations.

## What Is It?

A tool to visually compose shots instead of manually writing JS config objects. You'll:
1. See a live preview canvas
2. Drag characters to position them
3. Adjust scale, blur, layers with sliders
4. Copy the generated config code

## Why?

Shot configs like `shots/ots.js` have many numeric values:
- Character positions (x, y as 0-1 normalized)
- Scale factors
- Blur amounts
- Layer ordering

Editing these blind is tedious. A visual tool lets you see changes in real-time.

---

## Features

### MVP (what we're building)

- [ ] **Shot selector** — Dropdown to load existing shots from `shots/`
- [ ] **Canvas preview** — Shows shot with placeholder characters
- [ ] **Draggable characters** — Click and drag to reposition
- [ ] **Property panel** — Sliders for:
  - Position X/Y (or drag on canvas)
  - Scale (0.5 - 2.0)
  - Blur (0 - 20px)
  - Layer order (0, 1, 2)
  - Flip/mirror toggle
- [ ] **Config output** — Shows generated JS code
- [ ] **Copy button** — Copies config to clipboard

### Not in MVP

- Background selection (use default)
- Multiple character slots beyond 2
- Save directly to files (copy-paste instead)
- Undo/redo
- Presets

---

## Copy-Paste Workflow

The Shot Composer will **NOT** write files directly.

Instead:
1. Edit visually in the Composer
2. See generated config in a code panel
3. Click "Copy Config"
4. Manually paste into `shots/yourshot.js`

This keeps it simple—no file system permissions, no accidental overwrites.

---

## UI Layout

```
┌─────────────────────────────────────────────────────────┐
│  [Shot: OTS ▼]                          [Copy Config]   │
├────────────────────────────┬────────────────────────────┤
│                            │  SPEAKER                   │
│                            │  ────────                  │
│      Canvas Preview        │  Position: [0.7] [0.5]     │
│                            │  Scale:    [====|===] 1.0  │
│   (drag characters here)   │  Blur:     [|=========] 0  │
│                            │  Layer:    [2 ▼]           │
│                            │  Flip:     [ ] ☐           │
│                            │                            │
│                            │  LISTENER                  │
│                            │  ────────                  │
│                            │  Position: [0.2] [0.6]     │
│                            │  Scale:    [======|=] 1.3  │
│                            │  Blur:     [====|====] 10  │
│                            │  Layer:    [1 ▼]           │
├────────────────────────────┴────────────────────────────┤
│  // Generated config                                    │
│  export const myShot = {                                │
│    name: 'My Shot',                                     │
│    slots: { speaker: {...}, listener: {...} }           │
│  };                                                     │
└─────────────────────────────────────────────────────────┘
```

---

## File Structure

```
studio/src/
├── App.jsx                  # Add tab routing
├── components/
│   ├── TabNav.jsx           # Tab navigation (Previewer | Composer)
│   └── ...
│
└── composer/                # NEW
    ├── Composer.jsx         # Main view, orchestrates everything
    ├── ComposerCanvas.jsx   # Preview canvas with draggable characters
    ├── PropertyPanel.jsx    # Sidebar with sliders
    ├── ShotSelector.jsx     # Dropdown to pick/create shots
    ├── ConfigOutput.jsx     # Shows generated code
    ├── DraggableCharacter.jsx  # Individual draggable element
    └── useComposerState.js  # State management hook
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
- Designed for drag-and-drop
- Works well with React
- No extra animation library needed for basic drag

Framer Motion (~50KB) not needed for MVP—CSS transitions are enough.

---

## Data Flow

```
┌─────────────┐    drag/slider    ┌─────────────────┐
│  UI Input   │ ────────────────> │  Composer State │
└─────────────┘                   └────────┬────────┘
                                           │
                    ┌──────────────────────┼──────────────────────┐
                    │                      │                      │
                    ▼                      ▼                      ▼
            ┌──────────────┐      ┌──────────────┐      ┌──────────────┐
            │    Canvas    │      │   Property   │      │    Config    │
            │   Preview    │      │    Panel     │      │    Output    │
            └──────────────┘      └──────────────┘      └──────────────┘
```

State shape:
```javascript
{
  shotName: 'ots',
  slots: {
    speaker: { x: 0.7, y: 0.5, scale: 1.0, blur: 0, layer: 2, flip: false },
    listener: { x: 0.2, y: 0.6, scale: 1.3, blur: 10, layer: 1, flip: false }
  },
  // backgrounds not editable in MVP
}
```

---

## Implementation Steps

### Step 1: Tab Navigation
- [ ] Install `react-router-dom`
- [ ] Create `TabNav.jsx` component
- [ ] Update `App.jsx` with routes
- [ ] Previewer at `/` 
- [ ] Composer at `/composer`

### Step 2: Basic Composer Shell
- [ ] Create `Composer.jsx` with layout
- [ ] Create `useComposerState.js` hook
- [ ] Load shot configs from `shots/`
- [ ] Create `ShotSelector.jsx` dropdown

### Step 3: Canvas Preview
- [ ] Create `ComposerCanvas.jsx`
- [ ] Draw placeholder characters at positions
- [ ] Use static images (no video needed)

### Step 4: Drag and Drop
- [ ] Install `@dnd-kit/core`
- [ ] Create `DraggableCharacter.jsx`
- [ ] Convert pixel drag to normalized 0-1 coordinates
- [ ] Update state on drag end

### Step 5: Property Panel
- [ ] Create `PropertyPanel.jsx`
- [ ] Add sliders for scale, blur
- [ ] Add layer dropdown
- [ ] Add flip toggle
- [ ] Sync with canvas preview

### Step 6: Config Output
- [ ] Create `ConfigOutput.jsx`
- [ ] Generate JS code from state
- [ ] Add "Copy" button with clipboard API
- [ ] Syntax highlighting (optional)

### Step 7: Polish
- [ ] Style to match Previewer aesthetic
- [ ] Add keyboard shortcuts
- [ ] Test with all existing shots

---

## Placeholder Characters

For the preview canvas, we need static placeholder images. Options:

1. **Use first frame of existing videos** — Extract via canvas
2. **Create simple silhouettes** — Generic person shapes
3. **Use actual character thumbnails** — If we add them to assets

For MVP: Extract first frame from a neutral video programmatically.

---

## Success Criteria

Done when:
- [ ] Can switch between Previewer and Composer tabs
- [ ] Can load any existing shot config
- [ ] Can drag characters to new positions
- [ ] Can adjust scale/blur/layer via sliders
- [ ] Generated config matches expected format
- [ ] Copy button works
- [ ] Pasting into `shots/x.js` creates working shot

---

## Open Questions

1. **Mirroring** — OTS mirrors based on speaker seat. Show both states? Toggle?
2. **Backgrounds** — Show background in preview? Which one?
3. **New shots** — Start from blank or duplicate existing?

These can be decided during implementation.

