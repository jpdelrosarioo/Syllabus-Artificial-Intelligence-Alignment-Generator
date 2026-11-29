// Reactive client-side store for the editable LCUP syllabus template.
import { useEffect, useSyncExternalStore } from 'react';
import { API_ORIGIN, adminSettings } from './api.js';
import { DEFAULT_SYLLABUS_TEMPLATE, normalizeSyllabusTemplate, proportionalWidths, visiblePlanColumns } from './syllabusTemplateCore.js';

export { DEFAULT_SYLLABUS_TEMPLATE, normalizeSyllabusTemplate, proportionalWidths, visiblePlanColumns };

export function templateLogoSrc(template, side) {
  const tpl = template || DEFAULT_SYLLABUS_TEMPLATE;
  const version = side === 'left' ? tpl.header?.leftLogoVersion : tpl.header?.rightLogoVersion;
  if (version) return `${API_ORIGIN}/api/settings/template/logo/${side}?v=${encodeURIComponent(version)}`;
  return side === 'left' ? '/lcup-logo.png' : '/testmark-logo.png';
}

let currentTemplate = normalizeSyllabusTemplate(null);
let loadedOnce = false;
let inflight = null;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getSyllabusTemplate() {
  return currentTemplate;
}

export function setSyllabusTemplate(next) {
  currentTemplate = normalizeSyllabusTemplate(next);
  loadedOnce = true;
  emit();
  return currentTemplate;
}

export function subscribeSyllabusTemplate(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function fetchSyllabusTemplate({ force = false } = {}) {
  if (loadedOnce && !force) return Promise.resolve(currentTemplate);
  if (inflight && !force) return inflight;
  inflight = adminSettings.template()
    .then((res) => setSyllabusTemplate(res?.template || res))
    .catch(() => currentTemplate)
    .finally(() => { inflight = null; });
  return inflight;
}

export function useSyllabusTemplate() {
  const snapshot = useSyncExternalStore(subscribeSyllabusTemplate, getSyllabusTemplate, getSyllabusTemplate);
  useEffect(() => { fetchSyllabusTemplate(); }, []);
  return snapshot;
}
