import { describe, expect, it } from 'vitest';
import { revealer } from './reveal';

// Made-up provider details: never real ones in this repo.
const hash = (host: string) => (host === 'tv.example.test' ? 'host-1a2b3c4d' : host === 'list.example.test' ? 'host-99999999' : 'host-00000000');

describe('revealer', () => {
  const reveal = revealer(
    [
      { server: 'http://tv.example.test:8080', username: 'demo', password: 'p@ss' },
      { m3uUrl: 'http://list.example.test/get.php?username=m3uuser&password=m3upass&type=m3u' },
    ],
    hash,
  );

  it('puts the server and the login back into an API address', () => {
    expect(reveal('GET http://host-1a2b3c4d:8080/player_api.php?username=***&password=***&action=get_series')).toBe(
      'GET http://tv.example.test:8080/player_api.php?username=demo&password=p%40ss&action=get_series',
    );
  });

  it('fills the login in a stream address', () => {
    expect(reveal('http://host-1a2b3c4d:8080/live/***/***/123.ts')).toBe('http://tv.example.test:8080/live/demo/p%40ss/123.ts');
  });

  it('uses the login from an M3U address for that server', () => {
    expect(reveal('"url":"http://host-99999999/get.php?username=***&password=***&type=m3u"')).toBe(
      '"url":"http://list.example.test/get.php?username=m3uuser&password=m3upass&type=m3u"',
    );
  });

  it('fills the login for a server the log left readable', () => {
    expect(reveal('http://tv.example.test:8080/player_api.php?username=***&password=***')).toBe(
      'http://tv.example.test:8080/player_api.php?username=demo&password=p%40ss',
    );
  });

  it('names a server mentioned on its own', () => {
    expect(reveal('could not resolve host-1a2b3c4d')).toBe('could not resolve tv.example.test');
  });

  it('shows the server but not a login when two logins share it', () => {
    const shared = revealer(
      [
        { server: 'http://tv.example.test', username: 'one', password: 'first' },
        { server: 'http://tv.example.test', username: 'two', password: 'second' },
      ],
      hash,
    );
    expect(shared('http://host-1a2b3c4d/player_api.php?username=***&password=***')).toBe('http://tv.example.test/player_api.php?username=***&password=***');
  });

  it('leaves other servers and text alone', () => {
    expect(reveal('GET http://host-00000000/a?username=***')).toBe('GET http://host-00000000/a?username=***');
    expect(revealer([], hash)('anything')).toBe('anything');
  });
});
