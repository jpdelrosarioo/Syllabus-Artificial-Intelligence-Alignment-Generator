import { useEffect, useRef } from 'react';
import { notifications as notificationsApi } from './api';

// Polls /notifications/summary while the tab is visible and calls onChange when the counts or the latest
// message time changed since the last poll. Stops when disabled (signed out) or unmounted.
// Calls refresh() every intervalMs while the tab is visible, and once more when the tab becomes visible again, so what changed meanwhile
// (another person's new profile picture, for one) shows without a reload. It does not call on mount: the caller has just loaded.
export function usePeriodicRefresh(enabled, refresh, intervalMs = 60000) {
  const refreshRef = useRef(refresh);
  useEffect(() => { refreshRef.current = refresh; });
  useEffect(() => {
    if (!enabled) return undefined;
    const run = () => { if (document.visibilityState === 'visible') refreshRef.current(); };
    const id = setInterval(run, intervalMs);
    document.addEventListener('visibilitychange', run);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', run); };
  }, [enabled, intervalMs]);
}

// Subscribes to /notifications/stream (Server-Sent Events) for instant updates in both foreground and background tabs,
// and keeps /notifications/summary polling as a fallback if the stream drops or is unavailable.
export function useNotificationPolling(enabled, onChange, intervalMs = 25000, onYearChange = null) {
  const onChangeRef = useRef(onChange);
  const onYearChangeRef = useRef(onYearChange);
  useEffect(() => { onChangeRef.current = onChange; onYearChangeRef.current = onYearChange; });

  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;
    let last = null;
    let lastYear = undefined;
    let hiddenAt = 0;
    let sseConnected = false;
    let hadConnected = false;
    let burstTimer = null;
    let es = null;

    const triggerChange = () => {
      if (stopped) return;
      if (burstTimer) clearTimeout(burstTimer);
      burstTimer = setTimeout(() => {
        burstTimer = null;
        if (!stopped) onChangeRef.current();
      }, 150);
    };

    const tick = async (force = false) => {
      // When SSE is live, skip frequent background summary polls; the stream wakes this tab immediately.
      if (!force && document.visibilityState !== 'visible') {
        if (sseConnected) return;
        if (Date.now() - hiddenAt < 60000) return;
        hiddenAt = Date.now();
      }
      try {
        const s = await notificationsApi.summary();
        if (stopped) return;
        const year = s.activeAcademicYear ?? null;
        const yearChanged = lastYear !== undefined && year !== lastYear;
        lastYear = year;
        const key = `${s.unreadMessages}|${s.unreadNotifications}|${s.latestNotificationId ?? ''}|${s.latestMessageAt}|${year || ''}`;
        if (yearChanged && onYearChangeRef.current) onYearChangeRef.current(year);
        else if (last !== null && last !== key) onChangeRef.current();
        last = key;
      } catch {
        // offline or signed out: try again on the next tick
      }
    };

    if (typeof EventSource !== 'undefined') {
      try {
        es = new EventSource(notificationsApi.streamUrl(), { withCredentials: true });
        es.addEventListener('ready', () => {
          if (stopped) return;
          const reconnected = hadConnected;
          hadConnected = true;
          sseConnected = true;
          if (reconnected) tick(true); // catch up anything sent while disconnected
        });
        es.addEventListener('update', (event) => {
          if (stopped) return;
          let data = null;
          try { data = event.data ? JSON.parse(event.data) : null; } catch {}
          if (data && data.kind === 'year' && onYearChangeRef.current) {
            const nextYear = data.activeAcademicYear ?? null;
            if (lastYear !== nextYear) {
              lastYear = nextYear;
              onYearChangeRef.current(nextYear);
            }
            return;
          }
          triggerChange();
        });
        es.onerror = () => {
          sseConnected = false;
        };
      } catch {
        sseConnected = false;
      }
    }

    tick(true); // first call only records the baseline
    const id = setInterval(() => {
      if (!sseConnected) tick();
    }, intervalMs);
    // Low-frequency safety-net check even while SSE is connected (e.g., multi-instance deployment or missed event).
    const safetyId = setInterval(() => {
      if (sseConnected && document.visibilityState === 'visible') tick();
    }, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') tick(true); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      if (burstTimer) clearTimeout(burstTimer);
      if (es) es.close();
      clearInterval(id);
      clearInterval(safetyId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, intervalMs]);
}
