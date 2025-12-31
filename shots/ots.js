/**
 * OTS (Over-the-Shoulder) Shot Config
 * 
 * The classic dialogue shot. Speaker in focus, listener visible but blurred
 * in the foreground. Everything flips when the speaker changes.
 */

export const ots = {
  name: 'ots',
  
  // ─────────────────────────────────────────────────────────────────────────
  // BACKGROUND
  // ─────────────────────────────────────────────────────────────────────────
  // Which background to show?
  // 'speaker-perspective' = use the background from the speaker's side
  // (left speaker → left.png/webm, right speaker → right.png/webm)
  background: 'speaker-perspective',
  
  // ─────────────────────────────────────────────────────────────────────────
  // CHARACTER SLOTS
  // ─────────────────────────────────────────────────────────────────────────
  // Each slot defines where a character appears and how they look.
  // 
  // Slot names ('focus', 'foreground') are just labels for humans —
  // the renderer iterates through all slots and draws them by layer order.
  //
  // Roles:
  //   'speaker'  = whoever is talking right now (dynamic)
  //   'listener' = whoever is not talking (dynamic)
  //   'first'    = first character to appear in episode (static)
  //   'second'   = second character to appear (static)
  
  slots: {
    
    // The person talking — sharp, in focus, main subject
    focus: {
      role: 'speaker',
      angle: 'front-34',
      position: { x: 0.7, y: 0.85 },   // right side, feet near bottom
      scale: 1.0,
      blur: 0,
      flipX: false,
      layer: 2,                         // drawn on top
    },
    
    // The person listening — blurred, in foreground (closer to camera)
    foreground: {
      role: 'listener',
      angle: 'back-34',
      position: { x: 0.2, y: 0.95 },   // left side, closer/lower
      scale: 1.3,                       // bigger = closer to camera
      blur: 15,
      flipX: false,
      layer: 1,                         // drawn behind focus
    },
  },
  
  // ─────────────────────────────────────────────────────────────────────────
  // MIRRORING
  // ─────────────────────────────────────────────────────────────────────────
  // When the speaker is on the right seat, mirror the whole composition:
  // - All x positions flip (x becomes 1-x)
  // - All flipX values toggle
  // - Background switches to speaker's perspective
  //
  // This makes the shot always focus on the speaker, regardless of which
  // side they're on.
  mirrorWhenSpeakerOnRight: true,
};

