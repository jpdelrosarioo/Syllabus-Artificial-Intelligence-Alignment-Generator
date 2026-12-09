import test from 'node:test';
import assert from 'node:assert/strict';
import { detectInitialSurface, normalizeAppearance, resolveAppearance, resolveSurfaceTheme } from './appearance.js';

test('unknown values fall back to system', () => {
  assert.equal(normalizeAppearance('purple'), 'system');
  assert.equal(normalizeAppearance(null), 'system');
  assert.equal(normalizeAppearance('amoled'), 'amoled');
});
test('system follows the OS, the others are fixed', () => {
  assert.equal(resolveAppearance('system', true), 'dark');
  assert.equal(resolveAppearance('system', false), 'light');
  assert.equal(resolveAppearance('light', true), 'light');
  assert.equal(resolveAppearance('amoled', false), 'amoled');
});
test('surface themes: landing is always light, login follows device OS only, app honors preference', () => {
  assert.equal(resolveSurfaceTheme('landing', 'dark', true), 'light');
  assert.equal(resolveSurfaceTheme('landing', 'amoled', false), 'light');
  assert.equal(resolveSurfaceTheme('login', 'dark', false), 'light');
  assert.equal(resolveSurfaceTheme('login', 'amoled', false), 'light');
  assert.equal(resolveSurfaceTheme('login', 'light', true), 'dark');
  assert.equal(resolveSurfaceTheme('app', 'dark', false), 'dark');
  assert.equal(resolveSurfaceTheme('app', 'light', true), 'light');
  assert.equal(resolveSurfaceTheme('app', 'system', true), 'dark');
});
test('detectInitialSurface matches theme-init.js route rules', () => {
  assert.equal(detectInitialSurface({ pathname: '/', hash: '' }), 'landing');
  assert.equal(detectInitialSurface({ pathname: '/', hash: '#dashboard' }), 'app');
  assert.equal(detectInitialSurface({ pathname: '/login', hash: '' }), 'login');
  assert.equal(detectInitialSurface({ pathname: '/register/', hash: '' }), 'login');
  assert.equal(detectInitialSurface({ pathname: '/dashboard', hash: '' }), 'app');
});
