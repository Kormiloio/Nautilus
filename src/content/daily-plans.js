import montenegrinPilot from './daily-vocabulary/montenegrin-continuation-24-200.json';
import montenegrinSentenceFrames from './daily-vocabulary/montenegrin-sentence-frames.json';

// Explicitly authorized family pilot; metadata remains draft, not human-approved.
export const DAILY_PLANS = Object.freeze({});
export const PILOT_DAILY_PLANS = Object.freeze({ 'montenegrin-en': montenegrinPilot });
// Cumulative sentence frames are pack content; a pack without them gets no cumulative sentences.
export const PILOT_SENTENCE_FRAMES = Object.freeze({ 'montenegrin-en': montenegrinSentenceFrames });
export const DAILY_VOCABULARY_REVISION = 6;
export const DAILY_PILOT_REVISION = 7;
export const DAILY_SENTENCE_REVISION = 8;
export const DAILY_CUMULATIVE_REVISION = 9;
export const DAILY_THEME_ROTATION_REVISION = 11;
export const LATEST_CATALOG_REVISION = 11;
export const FOCUSED_PILOT_START_DAY = 27;

export function getFocusedPilotWordIds(metadata) {
  return metadata.wordIds || metadata.primary.newWordIds;
}

const range = (start, end) => Array.from({ length: end - start + 1 }, (_, index) => start + index);
const FOOD_TOPIC_DAYS = Object.freeze([...range(27, 50), ...range(171, 180)]);
const ALTERNATE_TOPIC_GROUPS = Object.freeze([
  range(51, 60),   // family and conversation
  range(61, 70),   // school, calendar, and routines
  range(71, 80),   // town and practical communication
  range(81, 90),   // weather and feelings
  range(91, 100),  // home
  range(101, 105), // clothing
  range(106, 115), // body, health, and safety
  range(116, 120), // shopping and money
  range(121, 130), // coast and sea
  range(131, 140), // sports, music, and art
  range(141, 150), // transport and travel
  range(151, 155), // hotels and Montenegro
  range(156, 165), // mountains, animals, and nature
  range(166, 170), // digital life
  range(181, 190), // stories and future plans
  range(191, 200), // culture and independent travel
]);

function getRotatedSourceDay(arcIndex) {
  if (arcIndex % 3 === 0) return FOOD_TOPIC_DAYS[Math.floor(arcIndex / 3) % FOOD_TOPIC_DAYS.length];
  const alternateIndex = arcIndex - Math.floor(arcIndex / 3) - 1;
  const group = ALTERNATE_TOPIC_GROUPS[alternateIndex % ALTERNATE_TOPIC_GROUPS.length];
  return group[Math.floor(alternateIndex / ALTERNATE_TOPIC_GROUPS.length) % group.length];
}

function getRotatedPilotMetadata(plan, day) {
  const offset = day - FOCUSED_PILOT_START_DAY;
  const arcIndex = Math.floor(offset / 3);
  const step = (offset % 3) + 1;
  const sourceDay = getRotatedSourceDay(arcIndex);
  const primary = plan.lessons.find(lesson => lesson.id === `voyage-${sourceDay}`);
  if (!primary) return null;
  return {
    phase: 'focus', step, primary, secondary: primary, wordIds: primary.newWordIds,
    title: `${primary.title} · Focus ${step} of 3`,
    description: `Focused family pilot · Stay with ${primary.title.toLocaleLowerCase()} for lesson ${step} of 3. A different theme follows this three-lesson arc.`,
  };
}

function getLegacyFocusedPilotMetadata(plan, day) {
  const offset = day - FOCUSED_PILOT_START_DAY;
  const cycleOffset = offset % 8;
  const sourceDay = FOCUSED_PILOT_START_DAY + Math.floor(offset / 8) * 2;
  const primary = plan.lessons.find(lesson => lesson.id === `voyage-${sourceDay}`);
  const secondary = plan.lessons.find(lesson => lesson.id === `voyage-${sourceDay + 1}`);
  if (!primary || !secondary) return null;
  if (cycleOffset < 3) return {
    phase: 'focus', step: cycleOffset + 1, primary, secondary, wordIds: primary.newWordIds,
    title: `${primary.title} · Focus ${cycleOffset + 1} of 3`,
    description: `Focused family pilot · Stay with ${primary.title.toLocaleLowerCase()} today. No unrelated review or grammar.`,
  };
  if (cycleOffset < 5) return {
    phase: 'bridge', step: cycleOffset - 2, primary, secondary,
    wordIds: cycleOffset === 3
      ? [...primary.newWordIds.slice(0, 7), ...secondary.newWordIds.slice(0, 3)]
      : [...primary.newWordIds.slice(5), ...secondary.newWordIds.slice(0, 5)],
    title: `${primary.title} → ${secondary.title} · Bridge ${cycleOffset - 2} of 2`,
    description: `Focused family pilot · Keep familiar ${primary.title.toLocaleLowerCase()} while gently introducing ${secondary.title.toLocaleLowerCase()}.`,
  };
  return {
    phase: 'focus', step: cycleOffset - 4, primary: secondary, secondary, wordIds: secondary.newWordIds,
    title: `${secondary.title} · Focus ${cycleOffset - 4} of 3`,
    description: `Focused family pilot · Stay with ${secondary.title.toLocaleLowerCase()} today. No unrelated review or grammar.`,
  };
}

// Revision 11 rotates three food lessons with two three-lesson arcs from very
// different themes. Older catalog revisions retain the original 3/2/3 rhythm.
export function getFocusedPilotMetadata(plan, lessonId, { rotated = true } = {}) {
  const day = Number(String(lessonId || '').replace('voyage-', ''));
  if (!Number.isInteger(day) || day < FOCUSED_PILOT_START_DAY || day > plan.endDay) return null;
  return rotated ? getRotatedPilotMetadata(plan, day) : getLegacyFocusedPilotMetadata(plan, day);
}
