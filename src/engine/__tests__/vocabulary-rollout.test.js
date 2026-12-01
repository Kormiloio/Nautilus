import { describe, it, expect, afterEach } from 'vitest';
import full from '../../content/daily-vocabulary/montenegrin-full-200.json';
import { validateDailyPlan } from '../daily-vocabulary.js';
import { setActiveLanguagePack, VOYAGE_LESSONS, getTopic, generateSession, getDailyVocabularyAllocation } from '../learning-engine.js';
import { buildFamilyPlaySteps } from '../family-play-session.js';
afterEach(() => setActiveLanguagePack('montenegrin-en'));
describe('Live continuation rollout and full-course draft', () => {
  it('authors 200 full days with 2,010 unique lexical entries', () => {
    expect(full.vocabulary).toHaveLength(2010);
    const allocations = validateDailyPlan(full, Array.from({length:200},(_,i)=>`voyage-${i+1}`), { requireReview:false });
    expect(allocations.size).toBe(200);
    expect(allocations.get('voyage-1').newItems).toHaveLength(20);
    expect(new Set(full.lessons.flatMap(lesson => lesson.newWordIds)).size).toBe(2010);
    for (const item of full.vocabulary) {
      expect(item.targetText).not.toMatch(/\s|[^\p{Script=Latin}\p{M}-]/u);
      expect(item.reviewStatus).toBe('draft');
    }
    expect(() => validateDailyPlan(full, full.lessons.map(lesson=>lesson.id))).toThrow(/review/);
  });
  it('activates only the registered pilot range in actual individual and family lessons', () => {
    setActiveLanguagePack('montenegrin-en');
    for (let day=24;day<=200;day++) {
      const lesson=VOYAGE_LESSONS[day-1];
      const individual=generateSession(lesson,[],{catalogRevision:11});
      const family=buildFamilyPlaySteps(lesson,getTopic(lesson.topicId),'same-session',{catalogRevision:11});
      expect(individual[0].items).toHaveLength(10);
      expect(family[1].items.map(item=>item.id)).toEqual(individual[0].items.map(item=>item.id));
      if (day < 27) expect(family[1].subtitle).toContain('pilot');
      else expect(family[1].subtitle).toContain('sentence pattern');
      expect(family.filter(step=>step.type==='family-quiz')).toHaveLength(day < 27 ? 20 : 5);
      if (day < 27) expect(family[2].reviewCount).toBe(10);
      else expect(family.some(step=>['family-grammar','family-story'].includes(step.type))).toBe(false);
    }
    expect(getDailyVocabularyAllocation(VOYAGE_LESSONS[22])).toBeNull();
    expect(getDailyVocabularyAllocation({id:'voyage-201'})).toBeNull();
  });
  it('keeps revision-5 family sessions on the original generator', () => {
    setActiveLanguagePack('montenegrin-en');
    const lesson=VOYAGE_LESSONS[23];
    const old=buildFamilyPlaySteps(lesson,getTopic(lesson.topicId),'old-session',{catalogRevision:5});
    expect(old.filter(step=>step.type==='family-quiz')).toHaveLength(6);
    expect(old.find(step=>step.type==='family-flashcards').title).not.toContain('10 new');
  });
  it('rotates three food lessons with six lessons from two different themes', () => {
    const words = day => getDailyVocabularyAllocation(VOYAGE_LESSONS[day - 1]).newItems.map(item => item.targetText);
    expect(words(27)).toEqual(words(28));
    expect(words(28)).toEqual(words(29));
    expect(words(30)).toEqual(words(31));
    expect(words(31)).toEqual(words(32));
    expect(words(33)).toEqual(words(34));
    expect(words(34)).toEqual(words(35));
    expect(words(36)).toEqual(words(37));
    expect(words(37)).toEqual(words(38));
    expect(words(27)).not.toEqual(words(30));
    expect(words(30)).not.toEqual(words(33));
    expect(words(36)).not.toEqual(words(27));
    expect(VOYAGE_LESSONS[26].title).toContain('Focus 1 of 3');
    expect(VOYAGE_LESSONS[29].title).toContain('Describing family');
    expect(VOYAGE_LESSONS[32].title).toContain('About school');
    expect(VOYAGE_LESSONS[35].title).toContain('Flavors and ingredients');
    expect(VOYAGE_LESSONS.slice(26).some(lesson => lesson.title.includes('Bridge'))).toBe(false);
  });
  it('keeps the original 3/2/3 schedule in catalog revisions 7 through 10', () => {
    const words = day => getDailyVocabularyAllocation(VOYAGE_LESSONS[day - 1], { rotated:false }).newItems.map(item => item.targetText);
    expect(words(27)).toEqual(words(28));
    expect(words(28)).toEqual(words(29));
    expect(words(30).slice(0, 7)).toEqual(words(27).slice(0, 7));
    expect(words(30).slice(7)).toEqual(words(32).slice(0, 3));
    expect(words(31)).toEqual([...words(27).slice(5), ...words(32).slice(0, 5)]);
    const old = buildFamilyPlaySteps(VOYAGE_LESSONS[29], null, 'revision-ten', { catalogRevision:10 });
    expect(old[1].title).toContain('Bridge 1 of 2');
  });
  it('preserves revision-6 sessions with the original 10-new and 10-review allocation', () => {
    const lesson=VOYAGE_LESSONS[26];
    const family=buildFamilyPlaySteps(lesson,getTopic(lesson.topicId),'revision-six',{catalogRevision:6});
    expect(family[1].items).toHaveLength(10);
    expect(family[2].reviewCount).toBe(10);
    expect(family.filter(step=>step.type==='family-quiz')).toHaveLength(20);
  });
  it('labels vocabulary as new only on its first appearance in the focused schedule', () => {
    const seen = new Set();
    for (let day = 24; day <= 200; day++) {
      const allocation = getDailyVocabularyAllocation(VOYAGE_LESSONS[day - 1]);
      if (allocation.focused) {
        expect(allocation.recap.newItems.map(item => item.id)).toEqual(allocation.newItems.filter(item => !seen.has(item.id)).map(item => item.id));
        expect(allocation.recap.recalledItems.map(item => item.id)).toEqual(allocation.newItems.filter(item => seen.has(item.id)).map(item => item.id));
      }
      allocation.newItems.forEach(item => seen.add(item.id));
    }
  });
  it('labels a theme word as review on the second and third focus lessons', () => {
    const allocation = day => getDailyVocabularyAllocation(VOYAGE_LESSONS[day - 1]);
    const word = allocation(27).newItems[0];
    expect(allocation(27).recap.newItems.some(item => item.id === word.id)).toBe(true);
    for (const day of [28, 29]) {
      expect(allocation(day).recap.newItems.some(item => item.id === word.id)).toBe(false);
      expect(allocation(day).recap.recalledItems.some(item => item.id === word.id)).toBe(true);
    }
    expect(allocation(28).recap.newItems).toEqual([]);
    const reflection = buildFamilyPlaySteps(VOYAGE_LESSONS[27], null, 'repeat', { catalogRevision: 11 }).at(-1);
    expect(reflection.recap.newItems).toEqual([]);
    expect(reflection.recap.recalledItems.length).toBeGreaterThan(0);
    expect(reflection.subtitle).not.toContain('new');
  });
  it('does not change another language pack', () => {
    setActiveLanguagePack('albanian-en');
    expect(getDailyVocabularyAllocation(VOYAGE_LESSONS[23])).toBeNull();
  });
});
