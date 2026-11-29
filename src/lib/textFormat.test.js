import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleBullet, toggleWrap } from './textFormat.js';

test('toggleWrap wraps and unwraps **bold**, *italic*, and __underline__', () => {
  const b1 = toggleWrap('Foundational: Match sets', 0, 13, '**');
  assert.equal(b1.value, '**Foundational:** Match sets');
  assert.equal(b1.value.slice(b1.selectionStart, b1.selectionEnd), 'Foundational:');

  // Toggling again unwraps it back
  const b2 = toggleWrap(b1.value, b1.selectionStart, b1.selectionEnd, '**');
  assert.equal(b2.value, 'Foundational: Match sets');
  assert.equal(b2.value.slice(b2.selectionStart, b2.selectionEnd), 'Foundational:');

  // Nested bold + underline on the same selection
  const u1 = toggleWrap(b1.value, b1.selectionStart, b1.selectionEnd, '__');
  assert.equal(u1.value, '**__Foundational:__** Match sets');

  // Italic does not mistake **bold** as italic
  const i1 = toggleWrap('**Topic** word', 10, 14, '*');
  assert.equal(i1.value, '**Topic** *word*');
  const i2 = toggleWrap('**Topic**', 2, 7, '*');
  assert.equal(i2.value, '***Topic***');
  const i3 = toggleWrap(i2.value, i2.selectionStart, i2.selectionEnd, '*');
  assert.equal(i3.value, '**Topic**');

  // Collapsed caret inserts marker pair when in empty space, or expands word when inside a word
  const emptyCaret = toggleWrap('', 0, 0, '**');
  assert.equal(emptyCaret.value, '****');
  assert.equal(emptyCaret.selectionStart, 2);
  assert.equal(emptyCaret.selectionEnd, 2);

  const wordCaret = toggleWrap('Sets', 2, 2, '__');
  assert.equal(wordCaret.value, '__Sets__');
});

test('toggleBullet adds and removes "- " bullets on single and multi-line selections', () => {
  const one = toggleBullet('Lecture', 0, 7);
  assert.equal(one.value, '- Lecture');
  const off = toggleBullet(one.value, 2, 9);
  assert.equal(off.value, 'Lecture');

  const multi = toggleBullet('First\nSecond', 1, 10);
  assert.equal(multi.value, '- First\n- Second');
  const multiOff = toggleBullet(multi.value, 0, multi.value.length);
  assert.equal(multiOff.value, 'First\nSecond');
});
