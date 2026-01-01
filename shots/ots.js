export const ots = {
    name: 'ots',
    background: 'speaker-perspective',
    slots: {
      slot1: {
        role: 'speaker',
        angle: 'front-34',
        position: { x: 0.64, y: 1.34 },
        scale: 2.0,
        blur: 0,
        flipX: false,
        layer: 2,
      },
  
      slot2: {
        role: 'listener',
        angle: 'back-34',
        position: { x: 0.11, y: 1.98 },
        scale: 3.0,
        blur: 15,
        flipX: false,
        layer: 4,
      }
    },
    mirrorWhenSpeakerOnRight: true,
  };