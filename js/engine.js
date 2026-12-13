import { BUDGETS, CATEGORIES, OCCUPATIONS, NEEDS, NEED_KEYWORDS, LIMITS } from './taxonomy.js';

const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hasKeyword = (text, keyword) => ` ${text} `.includes(` ${normalize(keyword)} `);

export function parseNeeds(text) {
  const normalized = normalize(text);
  return NEEDS.filter((need) => NEED_KEYWORDS[need].some((word) => hasKeyword(normalized, word)));
}

export function occupationGroup(text) {
  const normalized = normalize(text);
  // Prefer specific phrases such as "auto repair" over a general word like "repair".
  let match = 'other';
  let longest = 0;
  for (const occupation of OCCUPATIONS) {
    for (const keyword of occupation.keywords) {
      if (keyword.length > longest && hasKeyword(normalized, keyword)) {
        match = occupation.id;
        longest = keyword.length;
      }
    }
  }
  return match;
}

const GOOD_FOR_NEEDS = ['restless', 'calm', 'short'];
const singular = (word) => word.replace(/s$/, '');
const REQUEST_STOPWORDS = new Set(('time with make into together play hand keep morning afternoon evening night today '
  + 'family friend like love loved used have that this from they them some thing something anything everything '
  + 'good nice need want help idea activity activities mom dad home house hard really very much just feel feeling').split(' ').map(singular));
const asArray = (value) => Array.isArray(value) ? value : [];

function requestWords(text) {
  if (typeof text !== 'string') return [];
  const words = new Map();
  for (const word of normalize(text).split(' ')) {
    if (word.length > 3 && !REQUEST_STOPWORDS.has(singular(word)) && !words.has(singular(word))) words.set(singular(word), word);
  }
  return [...words.values()];
}

function matchingTextWords(activity, words) {
  const vocabulary = new Set(activity.keywords
    .flatMap((text) => normalize(text).split(' ')).map(singular));
  return words.filter((word) => vocabulary.has(singular(word)));
}

export function textMatches(text, activities) {
  const words = requestWords(text);
  return words.length > 0 && activities.some((activity) => matchingTextWords(activity, words).length > 0);
}

function rank(activity, profile, needs, likedCategories, words) {
  const occupation = profile.occupation.group !== 'other'
    && activity.occupations.includes(profile.occupation.group);
  const favoriteWords = new Set(normalize(profile.favorite).split(' ')
    .filter((word) => word.length > 3).map(singular));
  const keywordWords = new Set(activity.keywords.flatMap((word) => normalize(word).split(' ')).map(singular));
  const favorite = [...favoriteWords].filter((word) => keywordWords.has(word)).length;
  const interests = activity.categories.filter((category) => profile.interests.includes(category));
  const matchingNeeds = needs.filter((need) => GOOD_FOR_NEEDS.includes(need) && activity.goodFor.includes(need));
  const matchingSettings = needs.filter((need) => ['outdoor', 'indoor'].includes(need)
    && (activity.setting === need || activity.setting === 'either'));
  const textWords = matchingTextWords(activity, words);
  const liked = activity.categories.filter((category) => likedCategories.has(category)).length;
  const evening = profile.timeOfDay === 'evening' && activity.goodFor.includes('calm');
  const needReasons = {
    restless: `${profile.name} may enjoy this activity when feeling restless.`,
    calm: `A gentle choice for a calm moment with ${profile.name}.`,
    short: `This fits into about ten minutes with ${profile.name}.`,
    outdoor: `A way for ${profile.name} to enjoy some time outside.`,
    indoor: `Works well indoors with ${profile.name}.`,
  };
  const reasons = needs.filter((need) => matchingNeeds.includes(need) || matchingSettings.includes(need))
    .map((need) => needReasons[need]);

  if (occupation) {
    const label = OCCUPATIONS.find(({ id }) => id === profile.occupation.group).label.toLowerCase();
    reasons.push(`${profile.name} worked in ${label}, and familiar tasks from past work can bring comfort and a sense of purpose.`);
  }
  if (favorite) {
    reasons.push(`Close to something ${profile.name} loved: "${profile.favorite}".`);
  }
  if (interests.length) {
    const label = CATEGORIES.find(({ id }) => id === interests[0]).label.toLowerCase();
    reasons.push(`${profile.name}'s interest in ${label} can make this a familiar source of enjoyment.`);
  }
  if (liked) {
    reasons.push(`${profile.name} may enjoy a familiar kind of activity based on earlier favorites.`);
  }
  if (!reasons.length) {
    reasons.push(`${profile.name} may enjoy sharing a comfortable activity and a moment of connection.`);
  }

  if (textWords.length) reasons.unshift('Picked for ' + profile.name + ' because you mentioned "' + textWords[0] + '".');
  const score = [matchingNeeds.length + matchingSettings.length, textWords.length,
    Number(occupation), favorite, interests.length, liked, Number(evening)];
  const tags = [
    score[0] > 0 && 'need',
    textWords.length > 0 && 'mention',
    occupation && 'occupation',
    favorite > 0 && 'favorite',
    interests.length > 0 && 'interest',
    liked > 0 && 'liked',
  ].filter(Boolean);
  return { activity, reasons, tags, score };
}

export function suggest(profile, request, feedback, activities, count = 3) {
  profile = {
    ...profile,
    favorite: typeof profile.favorite === 'string' ? profile.favorite : '',
    interests: asArray(profile.interests),
    limits: Array.isArray(profile.limits) ? profile.limits
      : Object.hasOwn(profile, 'limits') ? LIMITS.map(({ id }) => id) : [],
    occupation: profile.occupation ?? { group: 'other', text: '' },
    budget: BUDGETS.includes(profile.budget) ? profile.budget : 'any',
    minutes: profile.minutes ?? 60,
  };
  request = { ...request, text: typeof request.text === 'string' ? request.text : '', needs: [...new Set(asArray(request.needs))], exclude: asArray(request.exclude) };
  feedback = { ...feedback, liked: asArray(feedback.liked), disliked: asArray(feedback.disliked), saved: asArray(feedback.saved) };
  const stage = profile.stage === 'unsure' ? 'middle' : profile.stage;
  const blocked = new Set([...feedback.disliked, ...request.exclude]);
  const hardMatches = activities.filter((activity) => !blocked.has(activity.id)
    && activity.stages.includes(stage)
    && (!profile.limits.includes('mobility') || activity.seated)
    && (!profile.limits.includes('hands') || !activity.needsHands)
    && (!profile.limits.includes('vision') || !activity.needsVision)
    && (!profile.limits.includes('hearing') || !activity.needsHearing));
  const minutes = request.needs.includes('short') ? Math.min(profile.minutes, 10) : profile.minutes;
  const filters = [
    // Activities have no clock-time field; evening uses the specified calming preference.
    ['timeOfDay', (activity) => profile.timeOfDay !== 'evening' || activity.goodFor.includes('calm')],
    ['minutes', (activity) => activity.minutes[0] <= minutes],
    ['budget', (activity) => activity.cost <= BUDGETS.indexOf(profile.budget)],
    ['needs', (activity) => ['outdoor', 'indoor'].every((setting) => !request.needs.includes(setting)
      || activity.setting === setting || activity.setting === 'either')],
  ];
  const relaxed = [];
  let candidates = hardMatches.filter((activity) => filters.every(([, filter]) => filter(activity)));
  for (let i = 0; candidates.length < count && i < filters.length; i++) {
    relaxed.push(filters[i][0]);
    candidates = hardMatches.filter((activity) => filters.slice(i + 1).every(([, filter]) => filter(activity)));
  }

  const likedCategories = new Set(activities.filter((activity) => feedback.liked.includes(activity.id))
    .flatMap((activity) => activity.categories));
  const words = requestWords(request.text);
  const ranked = candidates.map((activity) => rank(activity, profile, request.needs, likedCategories, words));
  ranked.sort((a, b) => {
    for (let i = 0; i < a.score.length; i++) {
      if (a.score[i] !== b.score[i]) return b.score[i] - a.score[i];
    }
    return a.activity.id < b.activity.id ? -1 : a.activity.id > b.activity.id ? 1 : 0;
  });

  const picks = [];
  const primaryCategories = new Set();
  const categoryCounts = new Map();
  while (picks.length < count && ranked.length) {
    let index = ranked.findIndex(({ activity }) => !primaryCategories.has(activity.categories[0]));
    if (index === -1) {
      index = ranked.findIndex(({ activity }) => activity.categories.every((category) =>
        (categoryCounts.get(category) || 0) < 2));
    }
    const [{ activity, reasons, tags }] = ranked.splice(index === -1 ? 0 : index, 1);
    picks.push({ activity, reasons, tags });
    primaryCategories.add(activity.categories[0]);
    for (const category of activity.categories) {
      categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
    }
  }
  return { picks, relaxed, exhausted: picks.length < count };
}
