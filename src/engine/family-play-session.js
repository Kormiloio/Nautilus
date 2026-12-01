import { DAILY_PILOT_REVISION, DAILY_VOCABULARY_REVISION, DAILY_SENTENCE_REVISION, DAILY_CUMULATIVE_REVISION, DAILY_THEME_ROTATION_REVISION, LATEST_CATALOG_REVISION } from '../content/daily-plans.js';
import { getSentencePractice } from './sentence-practice.js';
import { dailyVocabularySteps, getDailyVocabularyRecap } from './daily-vocabulary.js';
import { VOYAGE_LESSONS, getDailyVocabularyAllocation, buildQuiz, buildMatch, buildSentenceCompletion, createSeededRandom, getTopic, isBuildableSentence, shuffle } from './learning-engine.js';
import { getWeeklyGrammarTopicId, getWeeklyGrammarGame, buildWeeklyFamilyStory, buildWeeklyFamilyRoleplay } from './weekly-grammar.js';

function takeItems(items, count, random) {
  return shuffle(items, random).slice(0, Math.min(count, items.length));
}

function uniqueItems(items) {
  return [...new Map(items.filter(Boolean).map(item => [item.id, item])).values()];
}

const LESSON_MIX = {
  discover: { current: 8, review: 2, connection: 0, title: 'Discover Together', subtitle: 'Meet new words and reconnect them to your voyage' },
  recall: { current: 5, review: 5, connection: 1, title: 'Retrieve the Route', subtitle: 'Bring back recent language before adding more' },
  build: { current: 4, review: 3, connection: 5, title: 'Build Across Lessons', subtitle: 'Combine today’s words with language you already know' },
  use: { current: 3, review: 3, connection: 6, title: 'Use It Together', subtitle: 'Turn familiar words into useful family sentences' },
  checkpoint: { current: 5, review: 5, connection: 2, title: 'Voyage Checkpoint', subtitle: 'Mix new and older language without studying one list again' },
};

const CAMAJ_FAMILY_ID = 'ae060d7c-8c44-49f3-b825-54e5f8a84946';

function getCamajCatchUpItems(lesson, familyId) {
  if (familyId !== CAMAJ_FAMILY_ID) return [];
  const day = Number(String(lesson?.id || '').replace('voyage-', ''));
  if (!Number.isInteger(day) || day < 24) return [];
  const earlier = VOYAGE_LESSONS
    .filter(candidate => Number(String(candidate.id).replace('voyage-', '')) < 24)
    .flatMap(candidate => getTopic(candidate.topicId)?.items || []);
  const unique = uniqueItems(earlier);
  return unique.slice((day - 24) * 5, (day - 23) * 5);
}

export function getSpiralReviewTopics(lesson, random = Math.random, limit = 4) {
  const lessonIndex = VOYAGE_LESSONS.findIndex(candidate => candidate.id === lesson.id);
  if (lessonIndex < 1) return [];
  const ids = [];
  for (let index = lessonIndex - 1; index >= 0; index -= 1) {
    const topicId = VOYAGE_LESSONS[index].topicId;
    if (topicId && topicId !== lesson.topicId && !ids.includes(topicId)) ids.push(topicId);
  }
  const recent = ids.slice(0, Math.min(2, limit));
  const older = takeItems(ids.slice(recent.length), Math.max(0, limit - recent.length), random);
  return [...recent, ...older].map(getTopic).filter(Boolean);
}

export function getAvailableConnectionItems(topic, learnedTopicIds = []) {
  const learned = new Set(learnedTopicIds);
  return (topic?.connections || [])
    .filter(connection => connection.requiresTopicIds.every(topicId => learned.has(topicId)))
    .flatMap(connection => connection.items || []);
}

export function getLessonPreview(lesson, learnedTopicIds = []) {
  const daily = lesson ? getDailyVocabularyAllocation(lesson) : null;
  if (daily) return { lesson, topic: { ...(getTopic(lesson.topicId) || {}), title: lesson.title, items: daily.newItems }, lessonKind: String(lesson.type).replace('integration-', ''), reviewTopics: [{ id: 'daily-review', title: 'Earlier voyage words', items: daily.reviewItems }], connectionItems: [] };
  const random = createSeededRandom(`dashboard-preview:${lesson?.id || "next"}`);
  const learned = new Set(learnedTopicIds);
  const topic = lesson?.topicId ? getTopic(lesson.topicId) : null;
  const reviewTopics = getSpiralReviewTopics(lesson, random)
    .filter(reviewTopic => !learned.size || learned.has(reviewTopic.id));
  const connectionItems = topic ? getAvailableConnectionItems(topic, learnedTopicIds) : [];
  return {
    lesson,
    topic,
    lessonKind: String(lesson?.type || "discover").replace("integration-", ""),
    reviewTopics,
    connectionItems,
  };
}

export function getLessonRecap(lesson, learnedTopicIds = []) {
  const allocation = lesson ? getDailyVocabularyAllocation(lesson) : null;
  if (allocation) return getDailyVocabularyRecap(allocation);
  const preview = getLessonPreview(lesson, learnedTopicIds);
  return {
    newItems: (preview.topic?.items || []).slice(0, 1),
    recalledItems: preview.reviewTopics.flatMap(topic => topic.items || []).slice(0, 2),
    connection: preview.connectionItems[0] || null,
  };
}

export function buildFamilyPlaySteps(lesson, topic, sessionId, options = {}) {
  const random = createSeededRandom(`${sessionId}:${lesson.id}:family-full-session`);
  const catalogRevision = options.catalogRevision ?? LATEST_CATALOG_REVISION;
  const allocation = catalogRevision >= DAILY_VOCABULARY_REVISION
    ? getDailyVocabularyAllocation(lesson, { focused: catalogRevision >= DAILY_PILOT_REVISION, cumulative: catalogRevision >= DAILY_CUMULATIVE_REVISION, rotated: catalogRevision >= DAILY_THEME_ROTATION_REVISION })
    : null;
  if (allocation) {
    const catchUpItems = allocation.focused ? [] : getCamajCatchUpItems(lesson, options.familyId);
    const grammarItems = allocation.focused ? [] : getTopic(getWeeklyGrammarTopicId(lesson.id, options.familyId))?.items || [];
    return dailyVocabularySteps({ ...allocation, sentencePractice: catalogRevision >= DAILY_CUMULATIVE_REVISION ? allocation.sentencePractice : catalogRevision >= DAILY_SENTENCE_REVISION ? getSentencePractice(allocation) : null, catchUpItems, grammarItems, grammarGame: getWeeklyGrammarGame(lesson.id, options.familyId), grammarStory: grammarItems.length ? buildWeeklyFamilyStory(grammarItems, lesson.id, options.familyId) : null, grammarRoleplay: grammarItems.length ? buildWeeklyFamilyRoleplay(grammarItems, lesson.id, options.familyId) : null }, { buildQuiz, buildMatch, shuffle, random }, true);
  }
  const lessonKind = String(lesson.type || 'discover').replace('integration-', '');
  const grammarItems = getTopic(getWeeklyGrammarTopicId(lesson.id, options.familyId))?.items || [];
  const grammarStep = grammarItems.length ? [{ type: 'family-grammar', title: 'Weekly grammar mission', subtitle: getWeeklyGrammarGame(lesson.id, options.familyId), items: grammarItems }] : [];
  const grammarStory = grammarItems.length ? [buildWeeklyFamilyStory(grammarItems, lesson.id, options.familyId)] : [];
  const grammarRoleplay = grammarItems.length ? [buildWeeklyFamilyRoleplay(grammarItems, lesson.id, options.familyId)] : [];
  const mix = LESSON_MIX[lessonKind] || LESSON_MIX.discover;
  const reviewTopics = getSpiralReviewTopics(lesson, random);
  const reviewPool = reviewTopics.flatMap(reviewTopic => reviewTopic.items || []);
  const connectionPool = getAvailableConnectionItems(topic, reviewTopics.map(reviewTopic => reviewTopic.id));
  const currentItems = takeItems(topic?.items || [], mix.current, random);
  const reviewItems = takeItems(reviewPool, mix.review, random);
  const connectionItems = takeItems(connectionPool, mix.connection, random);
  const practiceItems = uniqueItems([...connectionItems, ...currentItems, ...reviewItems]);
  const fallbackPool = uniqueItems([...(topic?.items || []), ...reviewPool, ...connectionPool]);
  const completePool = practiceItems.length >= 6 ? practiceItems : uniqueItems([...practiceItems, ...takeItems(fallbackPool, 10, random)]);
  const quizItems = takeItems(completePool, 6, random);
  const conversationItems = takeItems(uniqueItems([...connectionItems, ...reviewItems, ...currentItems]), 6, random);
  const builderItems = takeItems(connectionItems.length ? connectionItems : uniqueItems([...reviewItems, ...currentItems]), 3, random)
    .filter(isBuildableSentence)
    .map(item => ({ ...item, tokens: shuffle(String(item.targetText).trim().split(/\s+/), random) }));

  const flashcards = {
    type: 'family-flashcards', title: mix.title, subtitle: mix.subtitle, items: completePool,
    reviewCount: reviewItems.length, connectionCount: connectionItems.length,
  };
  const matchItems = completePool.slice(0, 6);
  const match = {
    type: 'family-match', title: lessonKind === 'discover' ? 'Match as a Crew' : 'Connect Old and New',
    subtitle: 'Take turns connecting current and earlier language to its meaning', items: matchItems,
    targetItems: shuffle(matchItems, random), supportItems: shuffle(matchItems, random),
  };
  const quizzes = quizItems.map((item, index) => ({
    type: 'family-quiz', title: `Family Quiz · ${index + 1} of ${quizItems.length}`,
    subtitle: 'Choose an answer together, then reveal it', item,
    options: shuffle([item, ...takeItems(completePool.filter(candidate => candidate.id !== item.id), 3, random)], random),
  }));
  const conversations = conversationItems.map((item, index) => ({
    type: 'family-conversation', title: `Talk Together · Round ${index + 1}`,
    subtitle: 'Ask, answer, and make the phrase your own', item,
  }));
  const builder = builderItems.length ? [{
    type: 'family-sentence-builder', title: 'Build a Family Sentence',
    subtitle: 'Tap the words in order, then say the completed sentence together', items: builderItems,
  }] : [];
  const familySentence = builderItems[0]
    ? { prompt: builderItems[0].supportText, tokens: builderItems[0].tokens, answer: String(builderItems[0].targetText).trim().split(/\s+/) }
    : null;
  const completion = buildSentenceCompletion(familySentence, uniqueItems([...connectionItems, ...reviewItems, ...currentItems]), random);
  const sentenceCompletion = completion ? [{
    type: 'family-sentence-completion', title: 'Complete a Family Sentence',
    subtitle: 'Choose the missing familiar word that completes the sentence together', completion,
  }] : [];
  const activityOrder = {
    discover: [...grammarStep, ...grammarStory, ...grammarRoleplay, flashcards, match, ...quizzes, ...conversations],
    recall: [...grammarStep, ...grammarStory, ...grammarRoleplay, flashcards, ...quizzes, match, ...conversations],
    build: [...grammarStep, ...grammarStory, ...grammarRoleplay, flashcards, ...builder, ...sentenceCompletion, match, ...quizzes, ...conversations],
    use: [...grammarStep, ...grammarStory, ...grammarRoleplay, ...conversations, flashcards, ...builder, ...sentenceCompletion, match, ...quizzes],
    checkpoint: [...grammarStep, ...grammarStory, ...grammarRoleplay, ...quizzes, ...sentenceCompletion, match, flashcards, ...conversations],
  }[lessonKind] || [...grammarStep, ...grammarStory, ...grammarRoleplay, flashcards, match, ...quizzes, ...conversations];

  return [
    { type: 'ready', title: 'Is everyone ready?', subtitle: 'Join on each device before setting sail together.' },
    ...activityOrder,
    { type: 'family-reflection', title: 'Bring It Home', subtitle: 'Everyone completes one final speaking challenge', items: conversationItems, recap: {
      newItems: currentItems.slice(0, 1),
      recalledItems: reviewItems.slice(0, 2),
      connection: connectionItems[0] || null,
    } },
  ];
}
