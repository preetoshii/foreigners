export const ots = {
    name: 'ots',
    background: 'speaker-perspective',
    slots: {
      slot1: {
        role: 'speaker',
        angle: 'front-34',
        position: { x: 0.56, y: 1.46 },
        scale: 3.1,
        blur: 0,
        flipX: false,
        layer: 2,
      },
  
      slot2: {
        role: 'listener',
        angle: 'back-34',
        position: { x: 0.48, y: 3.00 },
        scale: 4.0,
        blur: 15,
        flipX: false,
        layer: 4,
      }
    },
    mirrorWhenSpeakerOnRight: true,
  };