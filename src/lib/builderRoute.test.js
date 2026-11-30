import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { builderHash, builderPath, builderState, isKnownAppPath, newImportJobId, pageOfHash, pageOfRoute, pagePath, readHash, routeOnLoad } from './builderRoute.js';
import { navItems } from '../data/initialData.js';

test('the page is read from clean paths and legacy hashes; a malformed route is no page', () => {
  assert.equal(pageOfRoute('/dashboard'), 'dashboard');
  assert.equal(pageOfRoute('/my-syllabi/'), 'my-syllabi');
  assert.equal(pageOfRoute('/builder?id=3&mode=upload'), 'builder');
  assert.equal(pageOfRoute({ pathname: '/reports', search: '', hash: '' }), 'reports');
  assert.equal(pageOfRoute({ pathname: '/', search: '', hash: '#reports' }), 'reports');
  assert.equal(pageOfRoute({ pathname: '/', search: '', hash: '' }), '');
  assert.equal(pagePath('dashboard'), '/dashboard');
  assert.equal(pageOfHash('#reports'), 'reports');
  assert.equal(pageOfHash('#/my-syllabi'), 'my-syllabi');
  assert.equal(pageOfHash('#builder?id=3&mode=upload'), 'builder');
  assert.equal(pageOfHash(''), '');
  assert.equal(pageOfHash('#%E0%A4%A'), '');
  assert.equal(readHash('#builder?id=3').params.get('id'), '3');
});

test('builder path and hash round-trip the draft, the open PDF import and its scan', () => {
  const path = builderPath({ id: 12, mode: 'upload', job: 'jabc12345678' });
  assert.equal(path, '/builder?id=12&mode=upload&job=jabc12345678');
  assert.deepEqual(builderState(path), { id: 12, mode: 'upload', job: 'jabc12345678' });
  assert.equal(builderPath({}), '/builder');
  const hash = builderHash({ id: 12, mode: 'upload', job: 'jabc12345678' });
  assert.equal(hash, '#builder?id=12&mode=upload&job=jabc12345678');
  assert.deepEqual(builderState(hash), { id: 12, mode: 'upload', job: 'jabc12345678' });
  assert.equal(builderHash({}), '#builder');
  assert.equal(builderHash({ id: 12, mode: 'form', job: 'jabc12345678' }), '#builder?id=12', 'a scan belongs to the upload tab only');
  assert.equal(builderHash({ mode: 'upload', job: 'bad id!' }), '#builder?mode=upload', 'an unusable job id is left out');
});

test('builder state drops anything unusable', () => {
  assert.equal(builderState('#reports'), null);
  assert.deepEqual(builderState('#builder'), { id: null, mode: null, job: null });
  assert.deepEqual(builderState('#builder?id=-4&mode=weird&job=jabc12345678'), { id: null, mode: null, job: null });
  assert.deepEqual(builderState('#builder?id=1.5&mode=upload&job=x'), { id: null, mode: 'upload', job: null });
});

test('a page load reopens the builder on a saved draft or an open PDF import, and a bare #builder opens My Syllabi as before', () => {
  assert.deepEqual(routeOnLoad('#builder'), { page: 'my-syllabi', editing: null, restore: null });
  assert.deepEqual(routeOnLoad('#builder?mode=upload&job=jabc12345678'), { page: 'builder', editing: null, restore: { mode: 'upload', job: 'jabc12345678' } });
  assert.deepEqual(routeOnLoad('#builder?id=7&mode=upload&job=jabc12345678'), { page: 'builder', editing: { syllabusId: 7 }, restore: { mode: 'upload', job: 'jabc12345678' } });
  assert.deepEqual(routeOnLoad('#builder?id=7'), { page: 'builder', editing: { syllabusId: 7 }, restore: { mode: 'form', job: null } });
  assert.deepEqual(routeOnLoad('#my-syllabi'), { page: 'my-syllabi', editing: null, restore: null });
  assert.deepEqual(routeOnLoad('#reports'), { page: 'reports', editing: null, restore: null });
  assert.deepEqual(routeOnLoad(''), { page: '', editing: null, restore: null });
});

test('scan ids are valid in the URL and differ each time, with or without crypto.randomUUID', () => {
  const a = newImportJobId(), b = newImportJobId();
  assert.notEqual(a, b);
  for (const id of [a, b]) assert.match(id, /^[A-Za-z0-9_-]{8,64}$/);
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
  try { assert.match(newImportJobId(), /^[A-Za-z0-9_-]{8,64}$/); }
  finally { Object.defineProperty(globalThis, 'crypto', saved); }
});

test('the rebuilt builder is the default: only VITE_NEW_BUILDER=false goes back, so a build without any .env ships the rebuilt one', () => {
  const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  assert.match(app, /const NEW_BUILDER = import.meta.env.VITE_NEW_BUILDER !== 'false';/);
});

test('refreshing on any known History API screen path mounts the app instead of 404, while unknown paths still show NotFound', () => {
  const known = new Set(navItems.map(([key]) => key));
  for (const path of ['/', '/index.html', '/dashboard', '/dashboard/', '/users', '/my-syllabi', '/builder', '/student-dashboard']) {
    assert.equal(isKnownAppPath(path, known), true, path);
  }
  for (const path of ['/adadasd', '/dashboard/extra', '/%E0%A4%A', '/api/users']) {
    assert.equal(isKnownAppPath(path, known), false, path);
  }
  assert.equal(pageOfRoute({ pathname: '/index.html', search: '', hash: '#reports' }), 'reports');
  const main = readFileSync(new URL('../main.jsx', import.meta.url), 'utf8');
  assert.match(main, /isKnownAppPath\(window\.location\.pathname/);
});
