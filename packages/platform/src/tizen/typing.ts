/** Samsung's keyboard (IME): its Done and Cancel keys (Enter and Esc on a USB keyboard send them too). */
export const IME_DONE = 65376;
export const IME_CANCEL = 65385;
/** The remote's Return (Back) button. Not the key map's "back": that includes Backspace, which the keyboard sends to delete. */
export const REMOTE_RETURN = 10009;

/** The text box being typed in, if any: then Samsung's keyboard is (or may be) on screen. */
export function typingIn(active: Element | null = document.activeElement): HTMLElement | null {
  return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') ? (active as HTMLElement) : null;
}

/**
 * While typing, the keys belong to Samsung's keyboard: its arrows move between its letters, and
 * Samsung asks apps not to block key presses there. Done, Cancel and Back close it, which Samsung
 * leaves to the app: take the focus off the text box. The app then has the keys again, on the
 * same field.
 */
export function closesKeyboard(e: { key?: string; keyCode?: number }): boolean {
  return e.keyCode === IME_DONE || e.keyCode === IME_CANCEL || e.keyCode === REMOTE_RETURN;
}
