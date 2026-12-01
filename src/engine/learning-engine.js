import { DAILY_PLANS, PILOT_DAILY_PLANS, PILOT_SENTENCE_FRAMES, DAILY_SENTENCE_REVISION, DAILY_CUMULATIVE_REVISION, DAILY_THEME_ROTATION_REVISION, LATEST_CATALOG_REVISION, getFocusedPilotMetadata, getFocusedPilotWordIds } from '../content/daily-plans.js';
import { buildCumulativeSentencePack } from './cumulative-sentences.js';
import { getSentencePractice } from './sentence-practice.js';
import { validateDailyPlan, dailyVocabularySteps } from './daily-vocabulary.js';
import montenegrin from '../content/topics.json';
import albanian from '../content/albanian.js';
import iraqiArabic from '../content/iraqi-arabic.js';
import mandaic from '../content/mandaic.js';
import spanish from '../content/spanish.js';
import italian from '../content/italian.js';
import french from '../content/french.js';

export const LANGUAGE_PACKS = new Map([
  [montenegrin.languagePack.id, montenegrin],
  [albanian.languagePack.id, albanian],
  [iraqiArabic.languagePack.id, iraqiArabic],
  [mandaic.languagePack.id, mandaic],
  [spanish.languagePack.id, spanish],
  [italian.languagePack.id, italian],
  [french.languagePack.id, french],
]);

let content = montenegrin;
export let LANGUAGE_PACK = content.languagePack;
export let TOPICS = content.topics;
export let BONUS_TOPICS = content.bonusTopics;
export let ALL_TOPICS = [...TOPICS, ...BONUS_TOPICS];

export const MONTH_NAMES = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'];
export const START_DATE = new Date(2026, 7, 10); // August 10, 2026

// Thirty core topics make up the ten-month voyage. The remaining three stay
// available in free practice as optional advanced/capstone material.
export let CURRICULUM_TOPIC_IDS = content.curriculum.months;
export let EXTRA_TOPIC_IDS = content.curriculum.extras;
let CURRICULUM_MONTH_BY_ID = new Map(
  CURRICULUM_TOPIC_IDS.flatMap((ids, monthIdx) => ids.map(id => [id, monthIdx + 1]))
);

export const LESSON_KINDS = [
  { type: 'discover', name: 'Discover', detail: 'Meet new words and hear them aloud' },
  { type: 'recall', name: 'Recall', detail: 'Bring yesterday’s language back' },
  { type: 'build', name: 'Build', detail: 'Put words into useful patterns' },
  { type: 'use', name: 'Use', detail: 'Speak, listen, and role-play' },
  { type: 'checkpoint', name: 'Checkpoint', detail: 'Show what you remember' },
];

export function getAvailableLanguagePacks() {
  return [...LANGUAGE_PACKS.values()].map(pack => pack.languagePack);
}

export function setActiveLanguagePack(packId) {
  const next = LANGUAGE_PACKS.get(packId);
  if (!next) throw new Error(`Unknown language pack: ${packId}`);
  content = next;
  LANGUAGE_PACK = content.languagePack;
  TOPICS = content.topics;
  BONUS_TOPICS = content.bonusTopics;
  ALL_TOPICS = [...TOPICS, ...BONUS_TOPICS];
  CURRICULUM_TOPIC_IDS = content.curriculum.months;
  EXTRA_TOPIC_IDS = content.curriculum.extras;
  CURRICULUM_MONTH_BY_ID = new Map(
    CURRICULUM_TOPIC_IDS.flatMap((ids, monthIdx) => ids.map(id => [id, monthIdx + 1]))
  );
  VOYAGE_LESSONS = buildVoyageLessons();
}

export function getTopics() {
  return TOPICS;
}

export function getBonusTopics() {
  return BONUS_TOPICS;
}

export function getCoreTopics() {
  return CURRICULUM_TOPIC_IDS.flat().map(getTopic).filter(Boolean);
}

export function getExtraTopics() {
  return EXTRA_TOPIC_IDS.map(getTopic).filter(Boolean);
}

export function getCurriculumMonth(topicId) {
  return CURRICULUM_MONTH_BY_ID.get(topicId) || null;
}

export function getTopic(id) {
  return ALL_TOPICS.find(t => t.id === id);
}

// Generate the 200 voyage lessons from topics
function buildVoyageLessons() {
  const lessons = [];
  let lessonNum = 1;

  for (let monthIdx = 0; monthIdx < 10; monthIdx++) {
    // 3 topic weeks, 1 integration week per month
    const monthTopics = CURRICULUM_TOPIC_IDS[monthIdx].map(getTopic);

    for (let weekInMonth = 0; weekInMonth < 4; weekInMonth++) {
      const weekNum = monthIdx * 4 + weekInMonth + 1;

      if (weekInMonth < 3) {
        // Topic Week: map to Topic A, B, or C
        const topic = monthTopics[weekInMonth];

        for (let dayIdx = 0; dayIdx < 5; dayIdx++) {
          const kind = LESSON_KINDS[dayIdx];
          lessons.push({
            id: `voyage-${lessonNum}`,
            number: lessonNum,
            month: monthIdx,
            week: weekNum,
            dayOfWeek: dayIdx + 1,
            topicId: topic.id,
            type: kind.type,
            title: `${topic.title}: ${kind.name}`,
            detail: kind.detail,
          });
          lessonNum++;
        }
      } else {
        // Integration Week (Week 4 of the month)
        for (let dayIdx = 0; dayIdx < 5; dayIdx++) {
          const kind = LESSON_KINDS[dayIdx];
          lessons.push({
            id: `voyage-${lessonNum}`,
            number: lessonNum,
            month: monthIdx,
            week: weekNum,
            dayOfWeek: dayIdx + 1,
            topicId: null, // mixed
            type: `integration-${kind.type}`,
            title: `Integration: ${kind.name}`,
            detail: `Review topics from Month ${monthIdx + 1}`,
          });
          lessonNum++;
        }
      }
    }
  }
  const pilotPlan = PILOT_DAILY_PLANS[content.languagePack.id];
  const dailyTitles = new Map((pilotPlan?.lessons || []).map(lesson => [lesson.id, lesson.title]));
  return lessons.map(lesson => {
    if (!dailyTitles.has(lesson.id)) return lesson;
    const focus = getFocusedPilotMetadata(pilotPlan, lesson.id);
    return {
      ...lesson,
      legacyTitle: lesson.title,
      pilotTitle: dailyTitles.get(lesson.id),
      title: focus?.title || dailyTitles.get(lesson.id),
      detail: focus ? 'One subject at a time · focused family pilot' : '10 new words and 10 review words · family pilot',
    };
  });
}

export let VOYAGE_LESSONS = buildVoyageLessons();

// Assign voyage lessons to local calendar dates skipping weekends
export function getLessonForDate(date) {
  const key = dateKey(date);
  return getVoyageSchedule().find(s => s.dateKey === key)?.lesson || null;
}

export function dateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(date, days) {
  const r = new Date(date);
  r.setDate(r.getDate() + days);
  return r;
}

// Map the 200 lessons to calendar weekdays starting at START_DATE
export function getVoyageSchedule() {
  const schedule = [];
  let currentDate = new Date(START_DATE);

  for (let i = 0; i < VOYAGE_LESSONS.length; i++) {
    // Skip weekends (Saturday=6, Sunday=0)
    while (currentDate.getDay() === 0 || currentDate.getDay() === 6) {
      currentDate.setDate(currentDate.getDate() + 1);
    }

    schedule.push({
      dateKey: dateKey(currentDate),
      date: new Date(currentDate),
      lesson: VOYAGE_LESSONS[i],
    });

    currentDate.setDate(currentDate.getDate() + 1);
  }

  return schedule;
}

// Helpers for activity building
export function shuffle(arr, random = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildMatch(items, pairsCount = 6, random = Math.random) {
  const n = Math.min(pairsCount, items.length);
  const chosen = shuffle(items, random).slice(0, n);
  const tiles = [];
  chosen.forEach((it, i) => {
    tiles.push({
      id: `target-${i}`, pairId: i, text: it.targetText, kind: 'target',
      languageTag: it.languageTag, script: it.script, direction: it.direction,
    });
    tiles.push({ id: `support-${i}`, pairId: i, text: it.supportText, kind: 'support' });
  });
  return { tiles: shuffle(tiles, random), selectedIds: [], matchedIds: [] };
}

export function buildQuiz(items, quizLength = 8, random = Math.random) {
  const count = Math.min(quizLength, items.length);
  const order = shuffle(items, random).slice(0, count);
  const questions = order.map(correct => {
    const distractorPool = items.filter(it => it.targetText !== correct.targetText);
    const distractors = shuffle(distractorPool, random).slice(0, Math.min(3, distractorPool.length));
    const options = shuffle([correct.targetText, ...distractors.map(d => d.targetText)], random);
    return {
      promptText: correct.supportText,
      correctAnswer: correct.targetText,
      options,
      correctItem: correct,
    };
  });
  return { questions, qIdx: 0, score: 0, selected: null, answered: false };
}

// Sentence builders are only created from reviewed authored phrases. The
// engine deliberately does not try to invent grammar by concatenating items.
export function isBuildableSentence(item) {
  const target = String(item?.targetText || '').trim();
  return target.split(/\s+/).length > 1 && !target.includes('/');
}

export function buildSentenceBuilder(items, random = Math.random) {
  const item = shuffle(items, random).find(isBuildableSentence);
  if (!item) return null;
  const answer = String(item.targetText).trim().split(/\s+/);
  return { item, prompt: item.supportText, tokens: shuffle(answer, random), answer };
}

// One blank is chosen from the same reviewed sentence. The choices are
// constrained reviewed tokens, never generated grammar or free-form text.
export function buildSentenceCompletion(sentence, reviewedItems = [], random = Math.random) {
  if (!sentence?.answer?.length || sentence.answer.length < 2) return null;
  const eligible = sentence.answer.map((token, index) => ({ token, index })).filter(({ token }) => /[\p{L}\p{N}]/u.test(token));
  if (!eligible.length) return null;
  const blankIndex = eligible[Math.floor(random() * eligible.length)].index;
  const answer = sentence.answer[blankIndex];
  const candidates = reviewedItems.flatMap(item => String(item?.targetText || '').trim().split(/\s+/))
    .filter(token => /[\p{L}\p{N}]/u.test(token) && token !== answer);
  const choices = shuffle([answer, ...[...new Set([...candidates, ...sentence.answer.filter(token => token !== answer)])].slice(0, 3)], random);
  if (new Set(choices).size < 2) return null;
  return {
    prompt: sentence.prompt,
    displayTokens: sentence.answer.map((token, index) => index === blankIndex ? '____' : token),
    blankIndex,
    choices: [...new Set(choices)],
    answer,
    completedSentence: sentence.answer,
  };
}

// Builds the session steps dynamically based on the lesson
export function createSeededRandom(seedText) {
  let seed = [...String(seedText)].reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 2166136261);
  return () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyVocabularyPlan() {
  return DAILY_PLANS[LANGUAGE_PACK.id] || null;
}

export function getPilotDailyVocabularyPlan() {
  return PILOT_DAILY_PLANS[LANGUAGE_PACK.id] || null;
}

export function getDailyVocabularyAllocation(lesson, { focused = true, cumulative = false, rotated = true } = {}) {
  if (!VOYAGE_LESSONS.some(candidate => candidate.id === lesson.id)) return null;
  const approved = getDailyVocabularyPlan();
  if (approved) return validateDailyPlan(approved, VOYAGE_LESSONS.map(candidate => candidate.id)).get(lesson.id);
  const pilot = getPilotDailyVocabularyPlan();
  if (!pilot || !pilot.lessons.some(candidate => candidate.id === lesson.id)) return null;
  const ids = Array.from({ length: pilot.endDay - pilot.startDay + 1 }, (_, index) => `voyage-${pilot.startDay + index}`);
  const allocations = validateDailyPlan(pilot, ids, { requireReview: false });
  const base = allocations.get(lesson.id);
  const metadata = focused ? getFocusedPilotMetadata(pilot, lesson.id, { rotated }) : null;
  if (!metadata) return { ...base, pilot: true };
  const inventory = new Map(pilot.vocabulary.map(item => [item.id, item]));
  const focusItems = getFocusedPilotWordIds(metadata).map(id => inventory.get(id));
  const introduced = new Set(pilot.priorWordIds || []);
  // Use the actual focused schedule: authored source days no longer match voyage days.
  for (const earlier of pilot.lessons) {
    if (earlier.id === lesson.id) break;
    const earlierFocus = getFocusedPilotMetadata(pilot, earlier.id, { rotated });
    const wordIds = earlierFocus ? getFocusedPilotWordIds(earlierFocus) : earlier.newWordIds;
    wordIds.forEach(id => introduced.add(id));
  }
  const result = {
    newItems: focusItems,
    reviewItems: [],
    pilot: true,
    focused: true,
    focusPhase: metadata.phase,
    focusStep: metadata.step,
    focusSourceDay: Number(metadata.primary.id.replace('voyage-', '')),
    voyageDay: lesson.number || Number(lesson.id.replace('voyage-', '')),
    priorWordIds: [...introduced],
    focusTitle: metadata.title,
    focusDescription: metadata.description,
    recap: {
      focused: true,
      newItems: focusItems.filter(item => !introduced.has(item.id)),
      recalledItems: focusItems.filter(item => introduced.has(item.id)),
    },
  };
  if (cumulative) {
    result.sentencePractice = buildCumulativeSentencePack(result, pilot.vocabulary, PILOT_SENTENCE_FRAMES[LANGUAGE_PACK.id]);
    result.focusDescription = 'Reuse familiar words in a short sentence pattern. Read and hear the pattern before practicing.';
  }
  return result;
}

export function generateSession(lesson, completedTopicIds, options = {}) {
  const revision = options.catalogRevision ?? LATEST_CATALOG_REVISION;
  const allocation = getDailyVocabularyAllocation(lesson, { focused: revision >= 7, cumulative: revision >= DAILY_CUMULATIVE_REVISION, rotated: revision >= DAILY_THEME_ROTATION_REVISION });
  if (allocation) return dailyVocabularySteps({ ...allocation, sentencePractice: revision >= DAILY_CUMULATIVE_REVISION ? allocation.sentencePractice : revision >= DAILY_SENTENCE_REVISION ? getSentencePractice(allocation) : null }, { buildQuiz, buildMatch, shuffle, random: options.random || Math.random });
  const steps = [];
  const random = options.random || Math.random;

  if (lesson.topicId) {
    const topic = getTopic(lesson.topicId);
    const prevTopic = TOPICS[TOPICS.indexOf(topic) - 1] || null;
    const learned = new Set(completedTopicIds || []);
    // Sentence builders are authored in topic connections. They appear only
    // when their prerequisite topics have already been learned.
    const connectionItems = (topic.connections || [])
      .filter(connection => (connection.requiresTopicIds || []).every(id => learned.has(id)))
      .flatMap(connection => connection.items || []);
    const reviewedSentence = buildSentenceBuilder(connectionItems, random);
    const reviewedCompletion = buildSentenceCompletion(reviewedSentence, connectionItems, random);
    const addSentencePractice = () => {
      if (!reviewedSentence) return;
      steps.push({
        type: 'sentence-builder',
        title: 'Build the Sentence',
        subtitle: 'Put familiar words in order to make a useful sentence',
        sentence: reviewedSentence,
      });
      if (reviewedCompletion) steps.push({
        type: 'sentence-completion',
        title: 'Complete the Sentence',
        subtitle: 'Choose the missing familiar word',
        completion: reviewedCompletion,
      });
    };

    // Step 0: Warmup (if previous topic exists)
    if (prevTopic) {
      steps.push({
        type: 'warmup',
        title: 'Warmup',
        subtitle: `Quick practice from ${prevTopic.title}`,
        items: prevTopic.items.slice(0, 5),
      });
    }

    if (lesson.type === 'discover') {
      // Discover Cycle: Flashcards -> Match
      steps.push({
        type: 'discover',
        title: 'New Vocabulary',
        subtitle: `Discover words for ${topic.title}`,
        items: topic.items,
      });
      steps.push({
        type: 'match',
        title: 'Recall Match',
        subtitle: 'Connect the translations',
        match: buildMatch(topic.items, 4, random),
      });
      addSentencePractice();
    } else if (lesson.type === 'recall') {
      // Recall Cycle: Flashcard review -> Quiz
      steps.push({
        type: 'recall-flash',
        title: 'Vocabulary Recall',
        subtitle: 'Self-assess your memory',
        items: shuffle(topic.items, random),
      });
      addSentencePractice();
      steps.push({
        type: 'quiz',
        title: 'Quick Quiz',
        subtitle: 'Test your understanding',
        quiz: buildQuiz(topic.items, 5, random),
      });
    } else if (lesson.type === 'build') {
      // Build Cycle: a short note -> a reviewed sentence -> recognition.
      steps.push({
        type: 'note',
        title: 'Sentence Pattern',
        subtitle: 'How sentences are structured',
        note: topic.note || 'Practice assembling phrases in this topic.',
      });
      addSentencePractice();
      steps.push({
        type: 'quiz',
        title: 'Pattern Practice',
        subtitle: 'Complete the sentences correctly',
        quiz: buildQuiz(topic.items, 6, random),
      });
    } else if (lesson.type === 'use') {
      // Use Cycle: Role-play Dialogue (if exists) or Listen & Repeat
      addSentencePractice();
      if (topic.dialogue) {
        steps.push({
          type: 'dialogue',
          title: 'Dialogue Practice',
          subtitle: 'Read the roles out loud',
          dialogue: topic.dialogue,
        });
      } else {
        steps.push({
          type: 'listen',
          title: 'Listen & Repeat',
          subtitle: 'Practice your pronunciation',
          items: topic.items,
        });
      }
    } else if (lesson.type === 'checkpoint') {
      // Checkpoint Cycle: Full Quiz -> Match
      steps.push({
        type: 'quiz',
        title: 'Topic Quiz',
        subtitle: 'Show what you remember',
        quiz: buildQuiz(topic.items, 8, random),
      });
      addSentencePractice();
      steps.push({
        type: 'match',
        title: 'Vocabulary Match',
        subtitle: 'Match all pairs to complete the topic',
        match: buildMatch(topic.items, 6, random),
      });
    }
  } else {
    // Integration Week Session
    // Pull items from topics in the current month
    const monthTopics = CURRICULUM_TOPIC_IDS[lesson.month].map(getTopic);
    const pool = monthTopics.flatMap(t => t.items);

    steps.push({
      type: 'quiz',
      title: 'Integration Quiz',
      subtitle: `Review from Month ${lesson.month + 1}`,
      quiz: buildQuiz(pool, 8, random),
    });
    steps.push({
      type: 'match',
      title: 'Integration Match',
      subtitle: 'Connect the words quickly',
      match: buildMatch(pool, 8, random),
    });
  }

  // Final step is always "done"
  steps.push({
    type: 'done',
    title: 'Completed!',
    subtitle: 'Awesome job!',
  });

  return steps;
}
