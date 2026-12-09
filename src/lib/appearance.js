// Appearance preference: system | light | dark | amoled. Kept in this browser (localStorage) and applied as data-theme on <html>;
// "system" follows the operating system and updates live when it changes.
// Surfaces:
//   - "landing": always light mode
//   - "login": default light mode, switching to dark only when the device/OS is set to dark
//   - "app": full user appearance preference (system | light | dark | amoled)
export const APPEARANCES = ['system', 'light', 'dark', 'amoled'];
const KEY = 'syllabus-appearance';
let activeSurface = 'app';

export function normalizeAppearance(value) {
  return APPEARANCES.includes(value) ? value : 'system';
}
export function resolveAppearance(preference, systemDark) {
  const p = normalizeAppearance(preference);
  return p === 'system' ? (systemDark ? 'dark' : 'light') : p;
}
export function resolveSurfaceTheme(surface, preference, systemDark) {
  if (surface === 'landing') return 'light';
  if (surface === 'login') return systemDark ? 'dark' : 'light';
  return resolveAppearance(preference, systemDark);
}
export function getAppearance() {
  try { return normalizeAppearance(localStorage.getItem(KEY)); } catch { return 'system'; }
}
const systemQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null);

export function applyAppearance(preference = getAppearance()) {
  if (typeof document === 'undefined') return 'light';
  const q = systemQuery();
  const theme = resolveSurfaceTheme(activeSurface, preference, !!(q && q.matches));
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme === 'light' ? 'light' : 'dark';
  return theme;
}
export function setAppearanceSurface(surface = 'app') {
  activeSurface = surface === 'landing' || surface === 'login' ? surface : 'app';
  return applyAppearance();
}
export function setAppearance(preference) {
  const value = normalizeAppearance(preference);
  try { localStorage.setItem(KEY, value); } catch { /* private mode: the choice lasts until reload */ }
  applyAppearance(value);
  return value;
}
export function detectInitialSurface(loc = typeof window !== 'undefined' ? window.location : null) {
  if (!loc) return 'app';
  const p = String(loc.pathname || '/').replace(/\/+$/, '') || '/';
  if (p === '/' && !loc.hash) return 'landing';
  if (p === '/login' || p === '/register') return 'login';
  return 'app';
}
// Call once at start-up: applies the saved choice and keeps OS-driven surfaces in step with the device theme.
export function initAppearance() {
  activeSurface = detectInitialSurface();
  applyAppearance();
  const q = systemQuery();
  if (q && q.addEventListener) {
    q.addEventListener('change', () => {
      if (activeSurface === 'login' || (activeSurface === 'app' && getAppearance() === 'system')) {
        applyAppearance();
      }
    });
  }
}
