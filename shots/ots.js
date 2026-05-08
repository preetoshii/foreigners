export const ots = {
  name: 'ots',
  background: 'speaker-perspective',
  slots: {
    slot1: {
      role: 'speaker',
      angle: 'front-34',
      position: { x: 0.56, y: 1.17 },
      scale: 1.9,
      blur: 0,
      flipX: false,
      layer: 2,
    },

    slot2: {
      role: 'listener',
      angle: 'back-34',
      position: { x: 0.45, y: 2.70 },
      scale: 3.3,
      blur: 15,
      flipX: false,
      layer: 4,
    }
  },
  mirrorWhenSpeakerOnRight: true,
};