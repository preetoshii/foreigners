# Frame-Perfect Canvas Rendering

> How we make the canvas feel like a real video — no flickers, no partial frames, ever.

## The Problem

When rendering video on canvas, you can get **flickering**:

1. **Partial frames** — User sees background, then character 1 appears, then character 2
2. **Missing elements** — Video frame isn't decoded yet, so nothing draws
3. **Stale frames** — After seeking, old frame shows briefly before new one

This looks janky. A real video never flickers — every frame is complete.

## The Solution: Two Techniques

We use **two techniques together** for bulletproof rendering:

### 1. ImageBitmap (Frame Capture)

**Problem:** When you call `ctx.drawImage(video, ...)`, the video might not have that frame ready (especially after seeking).

**Solution:** Capture the frame explicitly with `createImageBitmap(video)`. This **waits** until the frame is decoded, then gives you a GPU-backed image that's guaranteed ready.

```javascript
// ❌ Risky - frame might not be ready
ctx.drawImage(video, 0, 0);

// ✅ Safe - waits for frame, then instant draw
const frame = await createImageBitmap(video);
ctx.drawImage(frame, 0, 0);
```

### 2. Offscreen Buffer (Double Buffering)

**Problem:** Drawing multiple things to the visible canvas means user could theoretically see partial updates.

**Solution:** Draw everything to a hidden canvas first. Only copy to the visible canvas when the complete frame is ready.

```javascript
// Draw to hidden buffer
bufferCtx.drawImage(background, ...);
bufferCtx.drawImage(character1, ...);
bufferCtx.drawImage(character2, ...);
bufferCtx.drawImage(subtitles, ...);

// Copy complete frame to visible canvas (atomic, instant)
visibleCtx.drawImage(buffer, 0, 0);
```

## Why Both?

| Technique | What it guarantees |
|-----------|-------------------|
| ImageBitmap | Video frames are definitely ready to draw |
| Offscreen Buffer | User only sees complete frames, never partial |

Together = **bulletproof**. The canvas behaves exactly like a rasterized video.

## The Rendering Pipeline

```
┌─────────────────────────────────────────────────────────────┐
│  STEP 1: CAPTURE FRAMES                                     │
│                                                             │
│  For each video element that's visible:                     │
│    frame = await createImageBitmap(video)                   │
│                                                             │
│  This waits for the video decoder, so frame is guaranteed.  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  STEP 2: COMPOSITE TO BUFFER                                │
│                                                             │
│  Draw all layers to offscreen canvas (user can't see this): │
│    1. Background (image or captured video frame)            │
│    2. Back character (captured video frame, maybe blurred)  │
│    3. Front character (captured video frame)                │
│    4. Subtitles (canvas text API)                           │
│    5. Any effects                                           │
│                                                             │
│  Buffer now contains ONE complete frame.                    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  STEP 3: DISPLAY                                            │
│                                                             │
│  Copy buffer to visible canvas:                             │
│    visibleCtx.drawImage(buffer, 0, 0)                       │
│                                                             │
│  This is ONE operation. User sees complete frame or         │
│  nothing. No partial updates possible.                      │
└─────────────────────────────────────────────────────────────┘
```

## When Frames Are Captured

We don't capture 60 frames per second. That would be wasteful.

**Capture new frames when:**
- State changes (new dialogue line, different speaker)
- Seeking to a new position
- Video is animating (mouth moving) during playback

**Don't capture when:**
- Paused (same frame, just keep showing it)
- Nothing changed

## Performance

| Operation | Time | Notes |
|-----------|------|-------|
| `createImageBitmap(video)` | 1-3ms | Per video, waits for decode |
| Composite to buffer | <1ms | Just drawing images |
| Copy to visible | <0.5ms | Single drawImage |
| **Total per frame** | ~5ms | Plenty fast for 60fps (16ms budget) |

Memory: ~8MB per 1080p frame in buffer. Negligible.

## Code Structure

All rendering logic lives in `canvas-renderer.js`:

```
canvas-renderer.js
├── createRenderer()           # Factory function
│   ├── Offscreen buffer setup
│   ├── Frame capture helpers
│   └── Public API
│
├── captureVideoFrames()       # Step 1: ImageBitmap capture
├── compositeToBuffer()        # Step 2: Draw all layers
├── render()                   # Step 3: Copy to visible
│
└── Layer drawing functions
    ├── drawBackground()
    ├── drawCharacters()
    ├── drawSubtitles()
    └── drawEffects()
```

## For Export (Future)

This same pipeline is perfect for video export:

```javascript
for (let frameNum = 0; frameNum < totalFrames; frameNum++) {
  const time = frameNum / fps;
  
  // Seek all videos to exact time
  await seekAllVideos(time);
  
  // Capture + composite (same as preview)
  await captureVideoFrames();
  compositeToBuffer();
  
  // Send frame to encoder
  encoder.addFrame(buffer);
}
```

Frame-perfect export with zero flickering, guaranteed.

## Summary

1. **ImageBitmap** = "I definitely have this video frame ready"
2. **Offscreen Buffer** = "User only sees complete frames"
3. **Together** = Canvas that feels like a real video

No flickers. No partial frames. Every frame complete. Always.

