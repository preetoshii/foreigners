# Canvas Rendering

Simple canvas rendering for the Foreigners previewer.

## How It Works

1. **Fixed Resolution**: Canvas is always 1920×1080 internally. CSS scales it to fit.
2. **Animation Loop**: `requestAnimationFrame` runs at ~60fps when playing.
3. **Layers**: Background → Characters → Subtitles (drawn in order)

## Render Flow

```javascript
function render() {
  ctx.clearRect(0, 0, width, height);
  drawBackground();   // Image or video
  drawCharacters();   // From shot config
  drawSubtitles();    // Movie-style at bottom
}
```

## Character Positioning

- Positions are normalized (0-1): `{ x: 0.5, y: 1.0 }` = bottom center
- Scale 1.0 = character height is 70% of canvas
- Anchor point is bottom-center of character
- Shot config controls blur, flip, and layer order

## Shot System

The renderer reads from `shot.slots` to know where to place characters:

```javascript
{
  speaker: { position: {x, y}, scale, blur, flipX, layer, angle, role },
  listener: { ... }
}
```

Roles (`speaker`, `listener`, `first`, `second`) map to actual characters based on the scene.
