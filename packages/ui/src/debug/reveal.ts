/**
 * The debug screen shows a log with the real server and login in place of the hidden ones
 * (`host-1a2b3c4d`, `***`), so the owner can see exactly what the app asked. The log itself
 * keeps them hidden: this runs only when the screen shows a line or exports the file.
 */

export interface SavedLogin {
  server?: string;
  username?: string;
  password?: string;
  m3uUrl?: string;
}

interface Known {
  label: string;
  host: string;
  username?: string;
  password?: string;
}

const MASKED_PATH = /\/(live|movie|series|timeshift)\/\*\*\*\/\*\*\*\//g;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Builds the function that puts the real values back, from the device's saved playlists. */
export function revealer(logins: SavedLogin[], hashHost: (host: string) => string): (text: string) => string {
  const known: Known[] = [];
  for (const login of logins) {
    for (const address of [login.server, login.m3uUrl]) {
      if (!address) continue;
      let url: URL;
      try {
        url = new URL(address);
      } catch {
        continue;
      }
      const fromQuery = address === login.m3uUrl;
      known.push({
        label: hashHost(url.hostname),
        host: url.hostname,
        username: fromQuery ? (url.searchParams.get('username') ?? undefined) : login.username,
        password: fromQuery ? (url.searchParams.get('password') ?? undefined) : login.password,
      });
    }
  }
  // Two logins on one server: the log can't tell which a line used, so neither is shown.
  for (const k of known) {
    const others = known.filter((o) => o.label === k.label && (o.username !== k.username || o.password !== k.password));
    if (others.length) k.username = k.password = undefined;
  }
  if (!known.length) return (text) => text;
  return (text) => {
    let out = text;
    for (const k of known) {
      if (out.indexOf(k.label) < 0 && out.indexOf(k.host) < 0) continue;
      // Each address on that server (hidden as a label, or left readable like the app's own
      // address): the host, then its login where the log hid it.
      const server = `(?:${escapeRegExp(k.label)}|${escapeRegExp(k.host)})`;
      out = out.replace(new RegExp(`(\\w+://)${server}([^\\s"'<>\`]*)`, 'g'), (_m, scheme: string, rest: string) => {
        const user = k.username ? encodeURIComponent(k.username) : null;
        const pass = k.password ? encodeURIComponent(k.password) : null;
        let filled = rest;
        if (user) filled = filled.replace(/([?&](?:username|user)=)\*\*\*/g, `$1${user}`);
        if (pass) filled = filled.replace(/([?&](?:password|pass)=)\*\*\*/g, `$1${pass}`);
        if (user && pass) filled = filled.replace(MASKED_PATH, `/$1/${user}/${pass}/`);
        return scheme + k.host + filled;
      });
      // Bare mentions, like a name lookup that failed.
      out = out.split(k.label).join(k.host);
    }
    return out;
  };
}
