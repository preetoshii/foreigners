# Camera System Specification

> Virtual camera for cinematic effects in Foreigners episodes.

---

## Overview

The camera system adds cinematic movement to episodes through:
- **Zoom** — Push in/pull out for emphasis
- **Pan** — Subtle position shifts
- **Rotation** — Dutch angles, shake effects
- **Shake** — Per-frame micro-movement for organic feel

The camera is a viewport transform applied to the entire scene before rendering.

---

## Architecture

```
FSL Script
    ↓
Parser (extracts [camera:] tags)
    ↓
Timeline Generator
    ├── events[]        (dialogue, pauses, locations)
    └── cameraTrack[]   (camera keyframes with timestamps)
    ↓
Playback Loop
    ├── Current event → update display
    └── Current time → interpolate camera state
    ↓
Canvas Renderer
    ├── Apply camera transform (translate/scale/rotate)
    ├── Draw background + characters
    ├── Restore context
    └── Draw subtitles (unaffected by camera)
```

---

## Camera State

```javascript
{
  x: 0,           // Pan X offset (pixels)
  y: 0,           // Pan Y offset (pixels)
  zoom: 1.0,      // Scale factor (1.0 = normal)
  rotation: 0,    // Rotation in radians
  shake: 0,       // Shake intensity (0 = none, 1 = subtle, 2 = intense)
}
```

---

## FSL Syntax

Camera tags use the `[camera:]` prefix inline with dialogue:

```fsl
parth: [camera: push-in] Wait, what did you just say?
preet: [camera: slow-zoom] I think we have a problem.
parth: [camera: shake] This is insane!
preet: [camera: reset] Okay, let's calm down.
```

Camera tags are **sticky** — they persist until changed or reset.

### Available Presets

| Preset | Effect | Duration | Easing |
|--------|--------|----------|--------|
| `push-in` | Zoom to 1.15x | 0.3s | ease-out |
| `push-in-slow` | Zoom to 1.15x | 1.0s | ease-in-out |
| `pull-out` | Zoom to 1.0x | 0.5s | ease-in-out |
| `slow-zoom` | Zoom to 1.08x | line duration | linear |
| `shake` | Noticeable handheld (~5px) | instant | — |
| `shake-intense` | Strong shake (~9px) | instant | — |
| `shake-off` | Disable shake | instant | — |
| `dutch` | Rotate 4° | 0.3s | ease-out |
| `dutch-hard` | Rotate 10° | 0.3s | ease-out |
| `straighten` | Rotate to 0° | 0.3s | ease-in-out |
| `reset` | Return all to default | 0.5s | ease-in-out |

### Default Handheld Shake

A smooth organic handheld camera movement runs by default, similar to After Effects' wiggle() expression:
- Enabled by default at ~1.5px amplitude (very subtle)
- Uses layered sine waves at different frequencies for organic motion
- Includes subtle rotation drift for realism
- Smooth continuous movement (not per-frame random jitter)
- Can be disabled with `[camera: shake-off]`
- Increase with `[camera: shake]` (~5px) or `[camera: shake-intense]` (~9px)

---

## Timeline Integration

Camera keyframes are a parallel track on the timeline:

```javascript
{
  events: [...],
  cameraTrack: [
    { time: 0, state: { zoom: 1, rotation: 0, shake: 1 }, duration: 0 },
    { time: 2500, state: { zoom: 1.15 }, duration: 300, easing: 'ease-out' },
    { time: 8000, state: { zoom: 1.08 }, duration: 3000, easing: 'linear' },
    { time: 15000, state: { zoom: 1, rotation: 0, shake: 1 }, duration: 500, easing: 'ease-in-out' },
  ]
}
```

The renderer interpolates between keyframes based on current playback time.

---

## Canvas Transform

Applied in `render()` before drawing the scene:

```javascript
function render() {
  ctx.clearRect(0, 0, width, height);
  
  // Interpolate current camera state
  const cam = getCurrentCameraState(currentTime);
  
  // Add per-frame shake
  const shakeX = cam.shake * (Math.random() - 0.5) * 2;
  const shakeY = cam.shake * (Math.random() - 0.5) * 2;
  
  // Apply camera transform
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.rotate(cam.rotation);
  ctx.translate(-width / 2 + cam.x + shakeX, -height / 2 + cam.y + shakeY);
  
  drawBackground();
  drawCharacters();
  
  ctx.restore();
  
  // Subtitles rendered outside camera transform (always readable)
  drawSubtitles();
}
```

---

## Easing Functions

```javascript
const easings = {
  'linear': t => t,
  'ease-in': t => t * t,
  'ease-out': t => t * (2 - t),
  'ease-in-out': t => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
};
```

---

## Example Script

```fsl
seed: 77777

@kitchen

# Default shake is on

preet: Hey, we need to talk.
parth: [camera: push-in] What's wrong?

preet: [upset] [camera: shake-intense] I found out what you did.
parth: [camera: dutch] What are you talking about?

preet: [camera: slow-zoom] Don't play dumb with me.
parth: [upset] [...]

preet: [camera: reset] [neutral] Look, I'm not mad.
parth: [pleased] Really?

preet: [pleased] [camera: pull-out] Yeah, we'll figure it out.
```

---

## Implementation Files

| File | Changes |
|------|---------|
| `tools/parser/parser.js` | Extract `[camera:]` tags |
| `studio/core/timeline-generator.js` | Generate `cameraTrack[]` |
| `studio/core/canvas-renderer.js` | Apply camera transform |
| `studio/core/camera.js` | Camera state, presets, interpolation |

---

## Open Questions

1. Should camera be affected by seed? (Probably not — camera is intentional, not random)
2. Should there be shot-level camera defaults? (e.g., OTS always has slight shake)

---

*This document specifies the camera system for Foreigners.*

