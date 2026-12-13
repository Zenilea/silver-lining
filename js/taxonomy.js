export const STAGES = ['early', 'middle', 'late'];

export const CATEGORIES = [
  { id: 'music', label: 'Music' },
  { id: 'repair', label: 'Fixing and building' },
  { id: 'cooking', label: 'Cooking and baking' },
  { id: 'nature', label: 'Gardening and nature' },
  { id: 'arts', label: 'Arts and crafts' },
  { id: 'games', label: 'Games and puzzles' },
  { id: 'reading', label: 'Reading and news' },
  { id: 'reminiscence', label: 'Photos and memories' },
  { id: 'nurturing', label: 'Pets and nurturing' },
  { id: 'movement', label: 'Movement' },
  { id: 'household', label: 'Household tasks' },
  { id: 'outings', label: 'Outings' },
  { id: 'sensory', label: 'Sensory and relaxation' },
  { id: 'conversation', label: 'Conversation and stories' },
];

export const OCCUPATIONS = [
  {
    id: 'building_repair', label: 'Building and repair',
    keywords: ['building', 'repair', 'superintendent', 'maintenance', 'carpenter',
      'carpentry', 'plumber', 'plumbing', 'electrician', 'electrical', 'handyman',
      'handyperson', 'contractor', 'builder', 'construction', 'engineer', 'engineering',
      'architect', 'roofer', 'welder', 'machinist', 'woodworker', 'woodworking', 'painter'],
  },
  {
    id: 'office_finance', label: 'Office and finance',
    keywords: ['office', 'finance', 'accountant', 'accounting', 'bookkeeper',
      'bookkeeping', 'banker', 'banking', 'bank', 'teller', 'secretary', 'receptionist',
      'administrative', 'administrator', 'clerk', 'analyst', 'insurance', 'data entry'],
  },
  {
    id: 'teaching', label: 'Teaching',
    keywords: ['teaching', 'teacher', 'educator', 'education', 'professor', 'principal',
      'tutor', 'instructor', 'school', 'librarian', 'lecturer', 'coach'],
  },
  {
    id: 'health_caring', label: 'Health and caring',
    keywords: ['health', 'caring', 'nurse', 'nursing', 'doctor', 'physician', 'dentist',
      'therapist', 'caregiver', 'caregiving', 'hospital', 'medical', 'healthcare',
      'pharmacist', 'paramedic', 'social worker', 'counselor', 'aide'],
  },
  {
    id: 'homemaking', label: 'Homemaking and parenting',
    keywords: ['homemaking', 'homemaker', 'parenting', 'parent', 'mother', 'father',
      'stay at home', 'housewife', 'househusband', 'housekeeping', 'housekeeper',
      'childcare', 'child care', 'nanny', 'raising children', 'raising a family'],
  },
  {
    id: 'cooking_food', label: 'Cooking and food',
    keywords: ['cooking', 'food', 'cook', 'chef', 'baker', 'baking', 'bakery',
      'restaurant', 'caterer', 'catering', 'waiter', 'waitress', 'server', 'butcher',
      'kitchen', 'barista', 'bartender'],
  },
  {
    id: 'farming_gardening', label: 'Farming and gardening',
    keywords: ['farming', 'farmer', 'farm', 'gardening', 'gardener', 'garden',
      'landscaper', 'landscaping', 'horticulture', 'agriculture', 'rancher', 'ranch',
      'florist', 'groundskeeper', 'nursery'],
  },
  {
    id: 'music_arts', label: 'Music and arts',
    keywords: ['music', 'arts', 'musician', 'artist', 'singer', 'singing', 'actor',
      'actress', 'dancer', 'dancing', 'pianist', 'piano', 'guitarist', 'band',
      'orchestra', 'composer', 'designer', 'photographer', 'writer', 'potter', 'sculptor'],
  },
  {
    id: 'military_public', label: 'Military and public service',
    keywords: ['military', 'public service', 'veteran', 'army', 'navy', 'air force',
      'marine', 'marines', 'coast guard', 'soldier', 'sailor', 'police', 'officer',
      'firefighter', 'fireman', 'postal', 'mail carrier', 'government', 'civil service'],
  },
  {
    id: 'sales_retail', label: 'Sales and retail',
    keywords: ['sales', 'retail', 'salesperson', 'salesman', 'saleswoman', 'cashier',
      'shopkeeper', 'shop', 'store', 'merchant', 'customer service', 'real estate',
      'realtor', 'marketing'],
  },
  {
    id: 'driving_mechanics', label: 'Driving and mechanics',
    keywords: ['driving', 'mechanics', 'mechanic', 'driver', 'truck', 'trucker',
      'bus', 'taxi', 'chauffeur', 'delivery', 'automotive', 'auto repair', 'car repair',
      'diesel', 'pilot', 'transportation', 'railroad', 'train conductor'],
  },
  { id: 'other', label: 'Other', keywords: [] },
];

export const LIMITS = [
  { id: 'mobility', label: 'Uses a walker or wheelchair' },
  { id: 'hands', label: 'Limited use of hands' },
  { id: 'vision', label: 'Low vision' },
  { id: 'hearing', label: 'Hard of hearing' },
];

export const BUDGETS = ['home', 'small', 'any'];
export const TIMES = ['morning', 'afternoon', 'evening', 'any'];
export const MINUTES = [10, 20, 30, 60];
export const NEEDS = ['short', 'restless', 'calm', 'outdoor', 'indoor'];

export const NEED_KEYWORDS = {
  short: ['short', 'quick', 'brief', 'few minutes', 'little time', 'not much time',
    '10 minutes', 'ten minutes', '5 minutes', 'five minutes', 'fast', 'hurry', 'little while', 'short on time'],
  restless: ['restless', 'restlessness', 'pacing', 'fidgety', 'fidgeting', 'agitated',
    'agitation', 'wandering', 'bored', 'burn energy', 'pent up', 'antsy', 'sit still',
    'full of energy', 'moving around', 'walking around', 'tapping'],
  calm: ['calm', 'calming', 'quiet', 'peaceful', 'relax', 'relaxing', 'relaxation',
    'soothing', 'settle', 'unwind', 'anxious', 'anxiety', 'stressed', 'upset', 'worried',
    'nervous', 'tired', 'exhausted', 'worn out', 'tearful', 'sad', 'feeling down', 'overwhelmed', 'bedtime', 'before bed'],
  outdoor: ['outdoor', 'outdoors', 'outside', 'fresh air', 'walk', 'walking',
    'park', 'yard', 'backyard', 'patio', 'sunshine', 'sunny', 'sun', 'nice weather',
    'nice day', 'beautiful day', 'go out'],
  indoor: ['indoor', 'indoors', 'inside', 'rain', 'raining', 'rainy', 'storm',
    'stormy', 'snow', 'snowing', 'too hot', 'too cold', 'stay in', 'snowy', 'stuck inside',
    'stuck in the house', 'bad weather', 'stay inside', 'hot out', 'hot outside', 'cold out', 'cold outside', 'freezing', 'heat wave'],
};

export const SAMPLE_PROFILE = {
  name: 'Walter',
  stage: 'middle',
  occupation: { group: 'building_repair', text: 'Building maintenance supervisor' },
  interests: ['nature', 'music'],
  favorite: 'Tending the vegetable garden',
  limits: ['mobility'],
  budget: 'home',
  timeOfDay: 'morning',
  minutes: 30,
};
