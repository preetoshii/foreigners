# Shot System
(Note: May be stale)
> How we render characters, backgrounds, and compose scenes.

---

## What's a Shot Type?

In film/TV, a "shot type" describes how a scene is framed. Think of it like choosing a camera angle:

| Shot Type | What You See | When It's Used |
|-----------|--------------|----------------|
| **OTS** (Over-the-Shoulder) | One person in focus, the other's shoulder/back visible and blurred | Most dialogue — feels like you're in the conversation |
| **Two-Shot** | Both people visible, facing each other | Establishing a conversation, showing reactions |
| **Single** | Just one person, zoomed in | Emotional moments, monologues |

For Foreigners, the engine automatically composes these shots from our assets (character videos, backgrounds). You don't manually position anything — you pick a shot type, and the engine knows how to arrange everything.

---

## The Big Picture

```
Episode Script          Shot Config              Canvas
─────────────────       ─────────────           ──────────────────
                                                ┌────────────────┐
parth: Hey!        →    OTS says:          →    │  [background]  │
                        - speaker in focus       │    [preet]     │
                        - listener blurred       │      blur      │
                        - flip on change         │         [parth]│
                                                │     "Hey!"     │
                                                └────────────────┘
```

The shot config is the "recipe" that tells the renderer exactly where to put everything.

---

## How It Works

### Step 1: We Know Who's in the Scene

For any scene, we know:
- **Which characters** — e.g., parth and preet
- **Which seats** — assigned automatically by **order of first appearance**
  - First character to speak → left seat
  - Second character to speak → right seat

### Step 2: We Know Who's Speaking

From the timeline, we know:
- **Speaker** — who's talking right now (e.g., parth)
- **Listener** — the other person (e.g., preet)

### Step 3: The Shot Config Tells Us What to Draw

The OTS shot config says:
- "Put the **speaker** here, using their **front-34** angle, **no blur**"
- "Put the **listener** here, using their **back-34** angle, **blurred**"
- "Use the background from the **speaker's perspective**"
- "When the speaker is on the right seat, **mirror everything**"

### Step 4: The Renderer Draws It

The renderer follows the recipe:
1. Draw background
2. Draw listener (blurred, behind)
3. Draw speaker (sharp, in front)
4. Draw subtitle

---

## Shot Config Structure

Each shot type is its own file at the top level of the project. This makes it fun to add new shots — just create a new file!

```
shots/
  ots.js          ← over-the-shoulder config
  two-shot.js     ← two-shot config (future)
  single.js       ← single/closeup config (future)
  index.js        ← exports all shots
```

**Why top-level?** Shots are content-adjacent — they're creative configurations that define how scenes look. Like episodes and assets, they're something you browse and edit directly. Adding a new shot type should feel like adding content, not modifying code.

### What's in a Shot Config?

Here's what OTS looks like:

```javascript
// tools/previewer/shots/ots.js

export const ots = {
  name: 'ots',
  
  // ─────────────────────────────────────────
  // BACKGROUND
  // ─────────────────────────────────────────
  // Which background image/video to show?
  // Options: 'left', 'right', 'speaker-perspective', 'wide'
  background: 'speaker-perspective',
  
  // ─────────────────────────────────────────
  // CHARACTER SLOTS
  // ─────────────────────────────────────────
  // Each slot is a "spot" where a character can appear.
  // 
  // Slot NAMES (like "focus", "foreground") are just labels —
  // like naming layers in Photoshop. They help humans understand
  // the config, but the renderer just iterates through all slots.
  // Different shot types use different names that make sense for them.
  //
  // A shot can have 1 or 2 slots. A single-slot shot (like "single"
  // or "listener-reaction") only shows one character — the other
  // is off-screen but you can still hear their voice.
  
  slots: {
    
    // The person talking — sharp and in focus
    focus: {
      role: 'speaker',        // who fills this slot
      angle: 'front-34',      // which video angle to use
      position: { x: 0.7, y: 0.85 },  // where on screen (see below)
      scale: 1.0,             // size (1.0 = default, see below)
      blur: 0,                // blur amount in pixels (0 = sharp)
      flipX: false,           // mirror horizontally?
      layer: 2,               // draw order (higher = in front)
    },
    
    // The person listening — blurred in foreground
    foreground: {
      role: 'listener',
      angle: 'back-34',
      position: { x: 0.2, y: 0.95 },
      scale: 1.3,             // bigger = closer to camera
      blur: 15,
      flipX: false,
      layer: 1,               // drawn first (behind focus)
    },
  },
  
  // ─────────────────────────────────────────
  // MIRRORING
  // ─────────────────────────────────────────
  // When the speaker is on the right seat, should we flip
  // all the positions? (So the composition mirrors)
  mirrorWhenSpeakerOnRight: true,
};
```

---

## Understanding Position & Scale

### Position: Where on the Screen?

Position uses **normalized coordinates** from 0 to 1:

```
(0, 0) ─────────────────────── (1, 0)
  │                               │
  │                               │
  │         (0.5, 0.5)            │
  │            center             │
  │                               │
  │                               │
(0, 1) ─────────────────────── (1, 1)
```

- `x: 0` = left edge
- `x: 1` = right edge
- `x: 0.5` = horizontal center
- `y: 0` = top edge
- `y: 1` = bottom edge
- `y: 0.5` = vertical center

**Off-screen positioning:** Values outside 0-1 are allowed! Use `x: -0.2` to position 20% off the left edge, or `x: 1.3` for 30% off the right. This lets you crop characters at the edge or have them partially out of frame — just like moving a layer in Photoshop beyond the canvas bounds.

### Position Anchor: Bottom-Center

The position refers to the **bottom-center** of the character (where their feet are).

Why? Because:
- It's intuitive — `y: 1.0` puts feet at the bottom edge
- Characters "stand" on the position
- Scaling doesn't make them float

```
        ┌─────┐
        │     │
        │  😀 │  ← character
        │     │
        └──┬──┘
           │
         (x, y) ← position is here (feet)
```

### Scale: How Big?

Scale is a multiplier where:
- `scale: 1.0` = character fills **70% of canvas height** (standard full-body)
- `scale: 1.5` = 50% bigger (closer to camera)
- `scale: 0.8` = 20% smaller (further away)

---

## Understanding Roles

Each slot has a **role** — who should fill this slot?

There are two types of roles:

### Dynamic Roles (change throughout the episode)

| Role | Who It Means |
|------|--------------|
| `'speaker'` | Whoever is talking right now |
| `'listener'` | The other person (not talking) |

### Static Roles (fixed at episode start)

| Role | Who It Means |
|------|--------------|
| `'first'` | First character to speak in the episode |
| `'second'` | Second character to speak |

### Why Two Types?

**Dynamic roles** are for shots where the composition **follows the conversation**:
- In OTS, the focused character is always the speaker
- When speaker changes, a different character fills the "focus" slot
- The slot follows the role, not the character

**Static roles** are for shots where characters **stay in fixed positions**:
- In two-shot, the left character stays left, right stays right
- When speaker changes, characters don't move
- The slot follows the character, not the conversation

```
OTS (dynamic roles):                    TWO-SHOT (static roles):
┌─────────────────────┐                 ┌─────────────────────┐
│ Speaker changes →   │                 │ Speaker changes →   │
│ Focus shifts to     │                 │ Nobody moves,       │
│ new speaker         │                 │ positions are fixed │
└─────────────────────┘                 └─────────────────────┘
```

**OTS uses `speaker`/`listener`** — composition follows who's talking.

**Two-shot uses `first`/`second`** — characters stay in their assigned spots.

**Note:** `first`/`second` work for ANY static 2-character composition, not just left/right. The roles determine WHO fills each slot, the slot config determines WHERE they go. You could have top/bottom, front/back, or any other arrangement — just use `first`/`second` roles and set the positions however you want.

---

## Understanding Mirroring

Mirroring is for shots where **the composition flips based on who's speaking**. Most shot types don't need this — they have fixed positions regardless of speaker.

| Shot Type | Mirroring? | Why |
|-----------|------------|-----|
| **OTS** | `true` | Focus shifts to whoever is speaking |
| **Two-shot** | `false` | Both characters stay in fixed positions |
| **Single** | `false` | Only one character, no flip needed |

**OTS is special** — its whole point is to shift focus to the speaker. So when the speaker changes, the whole shot flips:

```
PARTH SPEAKING (left seat)         PREET SPEAKING (right seat)
┌─────────────────────┐            ┌─────────────────────┐
│      [left bg]      │            │      [right bg]     │
│                     │            │                     │
│ [preet]     [PARTH] │     →      │ [PARTH]     [preet] │
│  blur        focus  │            │  focus       blur   │
│                     │            │                     │
│    "Hey there!"     │            │    "What's up?"     │
└─────────────────────┘            └─────────────────────┘
```

The `mirrorWhenSpeakerOnRight: true` flag makes this happen automatically:
- All x positions flip (`x` becomes `1 - x`)
- All `flipX` values toggle
- Background switches to speaker's perspective

---

## Character Seats

We need to know which character sits where. This is assigned **automatically by order of first appearance**:

- First character to speak in the episode → **left seat**
- Second character to speak → **right seat**

```javascript
// During timeline generation, we build this automatically:
// 
// For test.episode where parth speaks first:
// seatAssignments = { parth: 'left', preet: 'right' }
//
// For an episode where preet speaks first:
// seatAssignments = { preet: 'left', parth: 'right' }
```

**Why this approach?**
- ✅ Automatic — no config needed
- ✅ Future-proof — works with any characters, not just parth/preet
- ✅ Consistent — same assignment throughout the episode
- ✅ Deterministic — same script always produces same result

**Edge case:** For first life, we only support 2-person scenes. If a third character speaks, we'll handle it gracefully later (error or ignore).

---

## Backgrounds

The shot config specifies which background to use:

| Value | Meaning |
|-------|---------|
| `'left'` | Always use `left.png` |
| `'right'` | Always use `right.png` |
| `'speaker-perspective'` | Use the background from the speaker's side |
| `'wide'` | Use `wide.png` (for two-shot, future) |

For OTS, we use `'speaker-perspective'` so the background shows what's behind the speaker.

---

## Video Management

Characters are videos — could be `.mov`, `.webm`, `.mp4`, or any format the browser supports. We don't assume a specific format; we just use whatever filename is in the manifest.

We need to:

1. **Preload videos** — Load both characters' videos when the scene starts
2. **Keep them playing** — Videos loop silently in the background
3. **Draw frames** — Each render tick, grab the current video frame and draw it to canvas

### Video Manager

We'll create `video-manager.js` — the video equivalent of `audio-manager.js`. Same pattern:

| | `audio-manager.js` | `video-manager.js` |
|---|---|---|
| **Manages** | Audio buffers | Video elements |
| **Preloads** | `preloadAll(paths)` | `preloadAll(paths)` |
| **Caches** | `Map<path, AudioBuffer>` | `Map<path, HTMLVideoElement>` |
| **Used by** | Timeline (for playback) | Renderer (for drawing frames) |

```javascript
// Pseudocode
const videoManager = {
  // Preload videos we'll need
  preloadAll(paths) { ... },
  
  // Get video element for a character/state/angle (already playing/looping)
  getVideo(path) { ... },
};
```

---

## Rendering Pipeline

**Where:** `tools/previewer/canvas-renderer.js`

The renderer already exists and draws subtitles. We'll expand it to also draw backgrounds and characters using the shot config.

Here's how the renderer draws a frame:

```javascript
function renderFrame() {
  const shot = shots.ots;  // current shot config
  const scene = getCurrentScene();  
  // scene = {
  //   speaker,          // character currently talking
  //   listener,         // character not talking  
  //   firstCharacter,   // first to appear (static)
  //   secondCharacter,  // second to appear (static)
  //   speakerSeat,      // 'left' or 'right'
  // }
  
  // Should we mirror everything?
  const mirror = shot.mirrorWhenSpeakerOnRight && scene.speakerSeat === 'right';
  
  // 1. BACKGROUND
  const bgSide = resolveBackground(shot.background, scene);
  drawBackground(bgSide);
  
  // 2. CHARACTERS (sorted by layer)
  const slots = Object.values(shot.slots).sort((a, b) => a.layer - b.layer);
  
  for (const slot of slots) {
    // Who fills this slot? Resolve role to actual character:
    // 'speaker'/'listener' → dynamic (who's talking now)
    // 'first'/'second' → static (order of appearance)
    const character = resolveRole(slot.role, scene);
    if (!character) continue;
    
    // Get position (possibly mirrored)
    let pos = slot.position;
    let flipX = slot.flipX;
    if (mirror) {
      pos = { x: 1 - pos.x, y: pos.y };
      flipX = !flipX;
    }
    
    // Draw the character
    drawCharacter(character, {
      angle: slot.angle,
      position: pos,
      scale: slot.scale,
      blur: slot.blur,
      flipX: flipX,
    });
  }
  
  // 3. SUBTITLE
  drawSubtitle(scene.speaker.text);
}
```

---

## Implementation Steps we took when making this

### Phase 1: Shot Config ✎

1. Create top-level `shots/` folder
2. Create `shots/ots.js` with the OTS shot config
3. Create `shots/index.js` that exports all shots

### Phase 2: Asset Loading ✎

1. Create `tools/previewer/video-manager.js` — video element management (same pattern as `audio-manager.js`)
2. Add background loading — backgrounds can be images (`.png`, `.jpg`) OR videos (`.webm`, `.mp4`, `.mov`)
3. Add video preloading for character videos
4. Make sure looping videos (characters, animated backgrounds) loop silently and are ready to draw frames from

### Phase 3: Scene State ✎

1. Add **seat assignment** to `timeline-generator.js`:
   - Scan events to find first two characters
   - First speaker → `first` (left seat)
   - Second speaker → `second` (right seat)
2. Track scene state during playback:
   - `speaker` / `listener` (dynamic, changes each event)
   - `firstCharacter` / `secondCharacter` (static, set at episode start)
   - `speakerSeat` ('left' or 'right')

### Phase 4: Renderer Update ✎

1. Update `canvas-renderer.js` to accept shot config + scene state
2. Implement `drawBackground()` — draw location background (image or video) based on shot config
3. Implement `drawCharacter()` — draw video frame with position/scale/blur/flip
4. Implement role resolution — map `speaker`/`listener`/`first`/`second` to actual characters
5. Implement mirroring — flip positions when `mirrorWhenSpeakerOnRight` is true

### Phase 5: Integration ✎

1. Connect renderer to scene state in `main.js`
2. Pass shot config and scene state each frame
3. Test with `test.episode` script
4. Tweak OTS parameters until composition looks good

### Phase 6: Polish ✎

1. Handle edge cases (missing assets, loading states)
2. Performance optimization if needed (blur is expensive)
3. Add visual debugging tools (show slot positions, etc.)

---

## Open Questions

Things we'll figure out as we build:

1. **Blur performance** — Canvas blur might be slow. We might need to:
   - Use CSS blur on a separate layer
   - Only re-blur when speaker changes
   - Accept some performance cost for now

## Resolved Questions

- **Video aspect ratio** — Not an issue. Videos are just layers we position on canvas, like After Effects. Scale uniformly, position anywhere, cropping happens naturally at canvas bounds.

- **State changes** — Keep it simple. Instant cut when emotion changes, no crossfade. Polish later if needed.

---

## Future Shot Types

Once OTS works, adding new shots is easy:

### Two-Shot (`two-shot.js`)

```javascript
export const twoShot = {
  name: 'two-shot',
  background: 'wide',
  
  slots: {
    left: {
      role: 'first',   // first character to appear → left side
      angle: 'side',   // future: side-facing video
      position: { x: 0.3, y: 0.85 },
      scale: 0.9,
      blur: 0,
      flipX: false,    // faces right
      layer: 1,
    },
    right: {
      role: 'second',  // second character to appear → right side
      angle: 'side',
      position: { x: 0.7, y: 0.85 },
      scale: 0.9,
      blur: 0,
      flipX: true,     // faces left (mirrored)
      layer: 1,
    },
  },
  
  mirrorWhenSpeakerOnRight: false,  // positions stay fixed
};
```

### Single (`single.js`)

```javascript
export const single = {
  name: 'single',
  background: 'speaker-perspective',
  
  slots: {
    center: {
      role: 'speaker',
      angle: 'front-34',
      position: { x: 0.5, y: 0.85 },
      scale: 1.4,     // zoomed in
      blur: 0,
      flipX: false,
      layer: 1,
    },
    // No second slot — only speaker visible
  },
  
  mirrorWhenSpeakerOnRight: false,
};
```

---

## Summary

- **Shot type** = a recipe for composing a scene
- **Shot config** = positions, scales, blur, angles for each character
- **Roles** (`speaker`/`listener`) decide who goes where
- **Mirroring** flips the composition when speaker changes sides
- **Each shot is a file** — easy to add new ones

First life: Just OTS. Get it working, make it look good, then we can add more shot types later.

---

*This plan will evolve as we build. Questions and revisions welcome!*

