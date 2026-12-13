const activity = (id, categories, overrides = {}) => ({
  id,
  title: id.replaceAll('-', ' '),
  summary: 'A familiar activity to share with a caregiver.',
  steps: ['Offer a choice.', 'Enjoy the activity together.'],
  categories,
  occupations: [],
  stages: ['early', 'middle', 'late'],
  adapt: {
    early: 'Offer a choice of materials.',
    middle: 'Offer one step at a time.',
    late: 'Share a familiar sound or texture.',
  },
  seated: true,
  needsHands: false,
  needsVision: false,
  needsHearing: false,
  setting: 'indoor',
  minutes: [5, 15],
  materials: ['Familiar household objects'],
  cost: 0,
  goodFor: ['calm', 'short'],
  keywords: [],
  safety: 'Stay nearby and stop if the activity causes discomfort.',
  source: 'fixture-source',
  ...overrides,
});

export const FIXTURES = [
  activity('repair-sort', ['repair'], {
    occupations: ['building_repair'], stages: ['early', 'middle'],
    needsHands: true, needsVision: true, keywords: ['tools', 'building'],
  }),
  activity('repair-bench', ['repair'], {
    occupations: ['building_repair'], stages: ['early'], seated: false,
    needsHands: true, needsVision: true, minutes: [30, 60], cost: 2,
    goodFor: ['restless'],
  }),
  activity('garden-plan', ['nature'], {
    occupations: ['farming_gardening'], needsHands: true, needsVision: true,
    keywords: ['vegetable', 'garden'], minutes: [20, 30], cost: 1,
  }),
  activity('garden-walk', ['nature', 'movement'], {
    seated: false, setting: 'outdoor', minutes: [20, 30], goodFor: ['restless'],
    keywords: ['garden'],
  }),
  activity('music-listen', ['music'], {
    occupations: ['music_arts'], needsHearing: true, keywords: ['big band', 'music'],
  }),
  activity('photo-album', ['reminiscence'], { needsVision: true }),
  activity('bread-mix', ['cooking'], {
    occupations: ['cooking_food'], stages: ['early', 'middle'],
    needsHands: true, minutes: [20, 40], cost: 1,
  }),
  activity('fabric-textures', ['sensory'], { keywords: ['fabric'] }),
  activity('familiar-conversation', ['conversation'], { keywords: ['stories'] }),
  activity('window-nature', ['nature'], { setting: 'either' }),
  activity('patio-visit', ['outings'], {
    setting: 'outdoor', minutes: [30, 60], cost: 2, goodFor: ['restless'],
  }),
  activity('towel-fold', ['household'], {
    occupations: ['homemaking'], needsHands: true,
    keywords: ['laundry'], goodFor: ['restless', 'short'],
  }),
];
