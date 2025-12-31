# Canvas Rendering

> How we render the preview canvas — avoiding partial frames and flickering.

## The Problem

When rendering multiple layers (background, characters, subtitles) to a canvas, users could theoretically see **partial frames** — the background drawn, then character 1 appears, then character 2.

## The Solution: Double Buffering

We use an **offscreen buffer** (hidden canvas) to composite all layers first, then copy the complete frame to the visible canvas in one atomic operation.

```
┌─────────────────────────────────────────────────────────────┐
│  STEP 1: COMPOSITE TO BUFFER (hidden canvas)                │
│                                                             │
│  Draw all layers in order:                                  │
│    1. Background (image or video)                           │
│    2. Characters (sorted by layer - back to front)          │
│    3. Subtitles                                             │
│    4. Effects (future)                                      │
│                                                             │
│  User can't see this canvas.                                │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  STEP 2: COPY TO VISIBLE CANVAS                             │
│                                                             │
│  visibleCtx.drawImage(buffer, 0, 0)                         │
│                                                             │
│  This is ONE operation. User sees complete frame or         │
│  nothing. No partial updates possible.                      │
└─────────────────────────────────────────────────────────────┘
```

## How It Works in Code

```javascript
// Create hidden buffer (same size as visible canvas)
const buffer = document.createElement('canvas');
buffer.width = 1920;
buffer.height = 1080;
const bufferCtx = buffer.getContext('2d');

function render() {
  // Draw to hidden buffer
  bufferCtx.clearRect(0, 0, width, height);
  drawBackground(bufferCtx);
  drawCharacters(bufferCtx);
  drawSubtitles(bufferCtx);
  
  // Copy complete frame to visible canvas
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(buffer, 0, 0);
}
```

## Animation Loop

The canvas uses `requestAnimationFrame` for smooth video playback:

```javascript
function startAnimationLoop() {
  function loop() {
    render();  // Draws current video frames
    requestAnimationFrame(loop);
  }
  loop();
}
```

This runs at ~60fps, pulling the current frame from each video element.

## State Updates

When scene state changes (new dialogue, different speaker), we update `currentState` and the next animation frame will render it:

```javascript
function setState(newState) {
  currentState = { ...currentState, ...newState };
  // Animation loop will pick up the change
  // If loop isn't running, render immediately
  if (!isAnimating) render();
}
```

## Layers

Layers are drawn in this order (back to front):

| Layer | Content | Notes |
|-------|---------|-------|
| 0 | Background | Image or video, switches based on speaker |
| 1 | Characters | Sorted by slot.layer (lower = further back) |
| 2 | Subtitles | Movie-style with outline |
| 3 | Effects | Future: transitions, filters |

## Character Drawing

Characters are positioned using normalized coordinates (0-1):
- `position.x`: Horizontal position (0.5 = center)
- `position.y`: Vertical position (1.0 = bottom of frame)
- Anchor point is **bottom-center** of character

Scale is relative to canvas height:
- `scale: 1.0` = character height is 70% of canvas
- `scale: 1.2` = character is 20% larger

## Future: ImageBitmap for Export

For frame-perfect video export, we'll add `createImageBitmap()` to capture video frames before drawing. This guarantees the frame is fully decoded before we try to use it.

Not needed for preview (videos play smoothly), but essential for export where every frame must be pixel-perfect.
