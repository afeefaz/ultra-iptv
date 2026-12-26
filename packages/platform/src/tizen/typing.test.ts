import { describe, expect, it } from 'vitest';
import { closesKeyboard, IME_CANCEL, IME_DONE, typingIn } from './typing';

describe("Samsung's keyboard", () => {
  it('closes on Done, Cancel and Back, and on nothing else', () => {
    expect(closesKeyboard({ keyCode: IME_DONE })).toBe(true);
    expect(closesKeyboard({ keyCode: IME_CANCEL })).toBe(true);
    expect(closesKeyboard({ keyCode: 10009 })).toBe(true);
    for (const keyCode of [37, 38, 39, 40, 13, 229, 8, 32, 48]) expect(closesKeyboard({ keyCode })).toBe(false);
    expect(closesKeyboard({ key: 'ArrowLeft', keyCode: 37 })).toBe(false);
  });

  it('counts only text boxes as typing', () => {
    expect(typingIn({ tagName: 'INPUT' } as Element)).not.toBeNull();
    expect(typingIn({ tagName: 'TEXTAREA' } as Element)).not.toBeNull();
    expect(typingIn({ tagName: 'DIV' } as Element)).toBeNull();
    expect(typingIn(null)).toBeNull();
  });
});
