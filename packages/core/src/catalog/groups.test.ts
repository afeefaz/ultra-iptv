import { describe, expect, it } from 'vitest';
import { applyHiddenRule, AUTO_COVERAGE, detectGroups, detectTags, groupKey, groupLabel, tagWords } from './groups';

const named = (...names: string[]) => names.map((name, i) => ({ id: String(i), name }));

describe('groupLabel', () => {
  it('finds a label in the patterns providers use', () => {
    expect(groupLabel('AR| News')).toBe('AR');
    expect(groupLabel('AR|News')).toBe('AR');
    expect(groupLabel('IL | News')).toBe('IL');
    expect(groupLabel('UK - Sports')).toBe('UK');
    expect(groupLabel('UK – Sports')).toBe('UK');
    expect(groupLabel('[FR] Films')).toBe('FR');
    expect(groupLabel('(DE) Sport')).toBe('DE');
    expect(groupLabel('ARABIC: Drama')).toBe('ARABIC');
    expect(groupLabel('VIP • Movies')).toBe('VIP');
    expect(groupLabel('## AR | Drama ##')).toBe('AR');
    expect(groupLabel('★ AR| Relax ★')).toBe('AR');
    expect(groupLabel('عربي | رياضة')).toBe('عربي');
  });

  it('ignores names that only look like it', () => {
    expect(groupLabel('Al-Noor')).toBeNull();
    expect(groupLabel('24/7 Movies')).toBeNull();
    expect(groupLabel('Sports')).toBeNull();
    expect(groupLabel('News 24 - 7')).toBe('News 24');
    expect(groupLabel('2024 - Movies')).toBeNull();
    expect(groupLabel('AR|')).toBeNull();
    expect(groupLabel('A much longer name than a label would be: Sports')).toBeNull();
  });

  it('treats case and spacing as the same group', () => {
    expect(groupKey('Ar | One')).toBe(groupKey('AR| Two'));
    expect(groupKey('Sports')).toBeNull();
  });
});

describe('detectGroups', () => {
  const live = named('AR| One', 'IL| One', 'AR| Two', 'FR| One', 'IL| Two', 'AR| Three', 'IL| Three', 'FR| Two', 'FR| Three', 'Adults');

  it('groups in first-seen order and leaves the rest in Other', () => {
    const result = detectGroups(live)!;
    expect(result.groups.map((g) => [g.label, g.items.length])).toEqual([['AR', 3], ['IL', 3], ['FR', 3]]);
    expect(result.other.map((c) => c.name)).toEqual(['Adults']);
  });

  it('puts a label with too few members in Other', () => {
    const result = detectGroups(live.concat(named('ES| One')))!;
    expect(result.groups).toHaveLength(3);
    expect(result.other.map((c) => c.name)).toEqual(['Adults', 'ES| One']);
  });

  it('keeps a small group once the pattern is clear', () => {
    const result = detectGroups(live.concat(named('IL2| One', 'IL2| Two')))!;
    expect(result.groups.map((g) => g.label)).toContain('IL2');
    expect(result.other.map((c) => c.name)).toEqual(['Adults']);
  });

  it('does not treat a couple of look-alike names as a pattern', () => {
    expect(detectGroups(named('Sports: One', 'Sports: Two', 'News: One', 'News: Two', 'Kids', 'Drama'))).toBeNull();
  });

  it('gives no groups to a provider without a pattern', () => {
    expect(detectGroups(named('Action', 'Comedy', 'Drama', 'Kids', 'News', 'Sports'))).toBeNull();
    expect(detectGroups([])).toBeNull();
  });

  it('gives no groups when a pattern is rare or a single group', () => {
    expect(detectGroups(named('AR| A', 'AR| B', 'AR| C', 'One', 'Two'))).toBeNull();
    const few = named('AR| A', 'AR| B', 'AR| C', 'IL| A', 'IL| B', 'IL| C');
    const many = named(...Array.from({ length: 20 }, (_, i) => `Name ${i}`));
    expect(detectGroups(few.concat(many))).toBeNull();
  });

  it('handles a thousand categories quickly', () => {
    const big = named(...Array.from({ length: 1000 }, (_, i) => `L${i % 40}| Category ${i}`));
    const start = performance.now();
    expect(detectGroups(big)!.groups).toHaveLength(40);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe('applyHiddenRule', () => {
  const cats = named('AR| Old', 'AR| New', 'IL| One');

  it('hides a new category in a hidden group', () => {
    expect(applyHiddenRule(cats, ['0'], { labels: ['AR'], shown: [] })).toEqual(['0', '1']);
  });

  it('respects one shown by hand, and other groups', () => {
    expect(applyHiddenRule(cats, ['0'], { labels: ['AR'], shown: ['1'] })).toEqual(['0']);
  });

  it('leaves everything alone with no rule', () => {
    const ids = ['2'];
    expect(applyHiddenRule(cats, ids, { labels: [], shown: [] })).toBe(ids);
  });
});

describe('auto mode', () => {
  it('only groups when the pattern explains at least half the list', () => {
    const patterned = ['AR| A', 'AR| B', 'AR| C', 'FR| A', 'FR| B', 'FR| C'].map((name) => ({ name }));
    const others = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Other ${i}` }));
    // 6 of 14 (43%): enough for On, not for Auto.
    expect(detectGroups([...patterned, ...others(8)])).not.toBeNull();
    expect(detectGroups([...patterned, ...others(8)], AUTO_COVERAGE)).toBeNull();
    // 6 of 10 (60%), like a big provider's movies: Auto groups them.
    expect(detectGroups([...patterned, ...others(4)], AUTO_COVERAGE)).not.toBeNull();
  });
});

describe('filters', () => {
  const cats = [
    ...['Alpha PPV', 'Beta Arena PPV', 'Gamma PPV', 'US| Delta PPV', 'UK| Epsilon Cup PPV'].map((name, i) => ({ id: `p${i}`, name })),
    ...['Acme 4K', 'FR| ACME', 'GR - ACME', 'Acme Kids'].map((name, i) => ({ id: `n${i}`, name })),
    ...['News', 'Music', 'Sports', 'Cooking', 'Gardening', 'Travel', 'Science', 'History', 'Comedy', 'Drama'].map((name, i) => ({ id: `o${i}`, name })),
  ];

  it('finds words that several categories share, whatever their group', () => {
    const tags = detectTags(cats);
    expect(tags[0].key).toBe('PPV');
    expect(tags[0].ids).toHaveLength(5);
    expect(tags.map((t) => t.key)).toContain('ACME');
  });

  it('ignores quality marks, group labels, and words in other scripts', () => {
    expect(tagWords('AR| EXAMPLE ᴿᴬᵂ ▶ مثال')).toEqual(['EXAMPLE']);
    expect(tagWords('Plain Movies - 2019 مثال')).toEqual(['PLAIN']);
    expect(tagWords('Sample Series [ مثال ]')).toEqual(['SAMPLE']);
    expect(tagWords('Acme Kids ⁴ᴷ ³⁸⁴⁰ᴾ')).toEqual(['ACME', 'KIDS']);
  });

  it('counts a word two categories share', () => {
    const few = [{ id: '1', name: 'Alpha One' }, { id: '2', name: 'Alpha Two' }, { id: '3', name: 'Beta' }, { id: '4', name: 'Gamma' }, { id: '5', name: 'Delta' }];
    expect(detectTags(few).map((t) => t.key)).toEqual(['ALPHA']);
  });

  it('shows at most 30, the most common first', () => {
    // 40 different words (WORDAA, WORDBA…), each shared by 2 to 6 categories.
    const word = (w: number) => `Word${String.fromCharCode(65 + (w % 26))}${String.fromCharCode(65 + Math.floor(w / 26))}`;
    const many = Array.from({ length: 40 }, (_, w) => Array.from({ length: 2 + (w % 5) }, (_, i) => ({ id: `${w}-${i}`, name: `${word(w)} ${i}` }))).flat();
    const tags = detectTags(many);
    expect(tags).toHaveLength(30);
    expect(tags[0].ids.length).toBeGreaterThanOrEqual(tags[29].ids.length);
  });

  it('needs enough categories, and not most of the list', () => {
    expect(detectTags([{ id: '1', name: 'Alpha Beta' }, { id: '2', name: 'Alpha Gamma' }])).toEqual([]);
    const all = Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: `Everything ${i}x` }));
    expect(detectTags(all)).toEqual([]);
  });

  it('hides a filter\'s categories, including ones that arrive later, unless shown by hand', () => {
    const rule = { labels: [], shown: ['p1'], tags: ['PPV'] };
    const later = [...cats, { id: 'p9', name: 'CA| TSN PPV' }];
    const hidden = applyHiddenRule(later, [], rule);
    expect(hidden).toContain('p0');
    expect(hidden).toContain('p9');
    expect(hidden).not.toContain('p1');
    expect(hidden).not.toContain('n0');
  });

  it('leaves a rule saved before filters alone', () => {
    expect(applyHiddenRule(cats, ['x'], { labels: [], shown: [] })).toEqual(['x']);
  });
});
