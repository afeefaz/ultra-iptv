import { describe, expect, it } from 'vitest';
import { mapJsonArray } from './jsonArray';

const all = (text: string, perBatch = 2) => mapJsonArray<unknown, unknown>(text, (x) => x, perBatch);

describe('mapJsonArray', () => {
  it('gives the same as JSON.parse, in batches', () => {
    const list = Array.from({ length: 11 }, (_, i) => ({ stream_id: i, name: `Film ${i}`, category_ids: [1, 2], info: { a: [i] } }));
    const text = JSON.stringify(list);
    for (const per of [1, 2, 3, 5, 2000]) expect(all(text, per)).toEqual(list);
  });

  it('copes with quotes, backslashes, commas and brackets inside names', () => {
    const list = [{ name: 'a "quoted", [b] {c}' }, { name: 'ends in a backslash \\' }, { name: '\\"' }, 'x,y', 5, null];
    expect(all(JSON.stringify(list))).toEqual(list);
    expect(all(JSON.stringify(list, null, 2), 1)).toEqual(list);
  });

  it('numbers the rows across batches', () => {
    expect(mapJsonArray<number, number>('[10,20,30,40,50]', (_, i) => i, 2)).toEqual([0, 1, 2, 3, 4]);
  });

  it('handles empty arrays and white space', () => {
    expect(all('[]')).toEqual([]);
    expect(all('  \n[ ]\n')).toEqual([]);
  });

  it('leaves anything but an array to the caller', () => {
    expect(all('{}')).toBeNull();
    expect(all('{"user_info":{}}')).toBeNull();
  });

  it('rejects broken text', () => {
    expect(() => all('[{"a":1},{"b":')).toThrow('not valid JSON');
    expect(() => all('[{"a":1},{b:2}]')).toThrow('not valid JSON');
  });
});
