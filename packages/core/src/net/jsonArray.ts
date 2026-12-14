import { AppError } from './http';

/** A list that can be turned into rows one entry at a time: an array, or a big JSON text (see mapJsonArray). */
export interface ListMap<T> {
  map<R>(fn: (item: T, index: number) => R): R[];
}

const QUOTE = 34;
const BACKSLASH = 92;
const COMMA = 44;
const OPEN_BRACE = 123;
const CLOSE_BRACE = 125;
const OPEN_BRACKET = 91;
const CLOSE_BRACKET = 93;

/**
 * Each element of a JSON array, parsed a few thousand at a time and handed to `fn`, so only that
 * batch of the provider's raw objects exists at once. JSON.parse on a whole 76 MB Movies list
 * (about 190,000 movies) made every raw object together, next to the rows built from them: about
 * 60 MB more at the peak. Returns null when the text isn't an array, for the caller's usual handling.
 */
export function mapJsonArray<T, R>(text: string, fn: (item: T, index: number) => R, perBatch = 2000): R[] | null {
  const n = text.length;
  let i = 0;
  while (i < n && text.charCodeAt(i) <= 32) i++;
  if (text.charCodeAt(i) !== OPEN_BRACKET) return null;
  const out: R[] = [];
  const flush = (from: number, to: number) => {
    const part = text.slice(from, to);
    if (!part.trim()) return;
    let batch: T[];
    try {
      batch = JSON.parse('[' + part + ']') as T[];
    } catch {
      throw new AppError({ code: 'format', message: 'The response was not valid JSON' });
    }
    for (let k = 0; k < batch.length; k++) out.push(fn(batch[k], out.length));
  };
  let depth = 0;
  let count = 0;
  let start = i + 1;
  for (let j = i + 1; j < n; j++) {
    const c = text.charCodeAt(j);
    if (c === QUOTE) {
      // Jump to the closing quote: names are most of the text, and indexOf is much faster than a loop.
      let end = text.indexOf('"', j + 1);
      while (end > 0) {
        let slashes = 0;
        while (text.charCodeAt(end - 1 - slashes) === BACKSLASH) slashes++;
        if (slashes % 2 === 0) break;
        end = text.indexOf('"', end + 1);
      }
      if (end < 0) break;
      j = end;
    } else if (c === OPEN_BRACE || c === OPEN_BRACKET) {
      depth++;
    } else if (c === CLOSE_BRACE || c === CLOSE_BRACKET) {
      if (depth === 0) {
        flush(start, j);
        return out;
      }
      depth--;
    } else if (c === COMMA && depth === 0 && ++count >= perBatch) {
      flush(start, j);
      start = j + 1;
      count = 0;
    }
  }
  throw new AppError({ code: 'format', message: 'The response was not valid JSON' });
}
