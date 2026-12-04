import { afterEach, describe, expect, it } from 'vitest';
import { CancelToken, getJson, replyDetail, setFallbackFetch, setFetch } from './http';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

afterEach(() => {
  setFetch((url, init) => fetch(url, init));
  setFallbackFetch(null);
});

describe('fetch with a native fallback', () => {
  it('uses fetch when it works and never touches the fallback', async () => {
    let native = 0;
    setFetch(async () => ok({ via: 'fetch' }));
    setFallbackFetch(async () => (native++, ok({ via: 'native' })));
    expect(await getJson('http://a.test/x')).toEqual({ via: 'fetch' });
    expect(native).toBe(0);
  });

  it('falls back when fetch fails without an answer, then goes straight to native for that server', async () => {
    let fetches = 0;
    setFetch(async () => {
      fetches++;
      throw new TypeError('Failed to fetch');
    });
    setFallbackFetch(async () => ok({ via: 'native' }));
    expect(await getJson('http://a.test/x')).toEqual({ via: 'native' });
    expect(await getJson('http://a.test/y')).toEqual({ via: 'native' });
    expect(fetches).toBe(1);
  });

  it('keeps HTTP errors from fetch (the server answered) instead of retrying natively', async () => {
    setFetch(async () => new Response('no', { status: 403 }));
    setFallbackFetch(async () => ok({ via: 'native' }));
    await expect(getJson('http://a.test/x')).rejects.toMatchObject({ info: { code: 'auth', status: 403 } });
  });

  it('asks natively when the server refuses the page with an odd 4xx, then stays native for it', async () => {
    let fetches = 0;
    setFetch(async () => (fetches++, new Response('no', { status: 469 })));
    setFallbackFetch(async () => ok({ via: 'native' }));
    expect(await getJson('http://a.test/x')).toEqual({ via: 'native' });
    expect(await getJson('http://a.test/y')).toEqual({ via: 'native' });
    expect(fetches).toBe(1);
  });

  it('keeps the refusal when native HTTP is refused too, and tries the page again next time', async () => {
    let fetches = 0;
    setFetch(async () => (fetches++, new Response('no', { status: 469 })));
    setFallbackFetch(async () => new Response('no', { status: 469 }));
    await expect(getJson('http://a.test/x')).rejects.toMatchObject({ info: { code: 'http', status: 469 } });
    await expect(getJson('http://a.test/x')).rejects.toMatchObject({ info: { status: 469 } });
    expect(fetches).toBe(2);
  });

  it('does not ask natively about a missing item', async () => {
    let native = 0;
    setFetch(async () => new Response('no', { status: 404 }));
    setFallbackFetch(async () => (native++, ok({ via: 'native' })));
    await expect(getJson('http://a.test/x')).rejects.toMatchObject({ info: { status: 404 } });
    expect(native).toBe(0);
  });

  it('retries native HTTP once after a dropped connection', async () => {
    let calls = 0;
    setFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    setFallbackFetch(async () => {
      calls++;
      if (calls === 1) throw new Error('unexpected end of stream');
      return ok({ via: 'native' });
    });
    expect(await getJson('http://a.test/x')).toEqual({ via: 'native' });
    expect(calls).toBe(2);
  });
});

describe('a refused request', () => {
  it("keeps the provider's own words with the status", async () => {
    setFetch(async () => new Response('<html><head><style>p{}</style></head><body><h1>Account expired</h1>\n<p>Contact&nbsp;your seller</p></body></html>', { status: 513 }));
    await expect(getJson('http://a.test/x')).rejects.toMatchObject({
      info: { code: 'http', status: 513, message: 'HTTP 513', detail: 'Account expired Contact your seller' },
    });
  });

  it('has no detail when the reply is empty', async () => {
    setFetch(async () => new Response('', { status: 503 }));
    const error = await getJson('http://a.test/x').catch((e: { info: Record<string, unknown> }) => e.info);
    expect(error).toMatchObject({ status: 503 });
    expect(error).not.toHaveProperty('detail');
  });

  it('shortens a long reply', () => {
    const detail = replyDetail('x'.repeat(1000))!;
    expect(detail.length).toBe(200);
    expect(detail.endsWith('…')).toBe(true);
  });
});

describe('Stop', () => {
  it('gives up a request at once', async () => {
    setFetch(() => new Promise<Response>(() => undefined));
    const stop = new CancelToken();
    const pending = getJson('http://a.test/x', { cancel: stop });
    setTimeout(() => stop.cancel(), 5);
    await expect(pending).rejects.toMatchObject({ info: { code: 'cancelled' } });
  });

  it('refuses to start once stopped', async () => {
    let asked = 0;
    setFetch(async () => (asked++, ok({})));
    const stop = new CancelToken();
    stop.cancel();
    await expect(getJson('http://a.test/x', { cancel: stop })).rejects.toMatchObject({ info: { code: 'cancelled' } });
    expect(asked).toBe(0);
  });
});
