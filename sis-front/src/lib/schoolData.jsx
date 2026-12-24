import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, apiJson } from './api';

/**
 * Numbers and student list for administrators, taken from the last complete sync on the server.
 * They load at once. If they are old, a new sync runs in the background and the old numbers stay up
 * until it finishes.
 */
const SchoolDataContext = createContext(null);

const POLL_MS = 8000;
const POLL_LIMIT = 80; // a little over the server's own 10 minute limit
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function SchoolDataProvider({ enabled, lmsName, children }) {
  const [metrics, setMetrics] = useState(null);
  const [students, setStudents] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const run = useRef(0); // changes when the provider stops, so late answers are ignored

  const load = useCallback(async (current) => {
    if (current !== run.current) return null; // signed out or changed role meanwhile
    const [nextMetrics, list] = await Promise.all([
      apiJson('/api/moodle/overview-metrics'),
      apiJson('/api/moodle/site-students'),
    ]);
    if (current !== run.current) return null;
    setMetrics(nextMetrics);
    setStudents(list.students || []);
    setLoadFailed(false);
    return nextMetrics;
  }, []);

  const waitForRunningSync = useCallback(async (current) => {
    for (let i = 0; i < POLL_LIMIT && current === run.current; i += 1) {
      await wait(POLL_MS);
      if (current !== run.current) return;
      const latest = await apiJson('/api/moodle/overview-metrics').catch(() => null);
      if (latest && !latest.sync.running) return;
    }
  }, []);

  const sync = useCallback(async () => {
    const current = run.current;
    setSyncing(true);
    try {
      // A dropped connection does not stop the sync on the server, so then we wait for it as well.
      const res = await apiFetch('/api/moodle/sync', { method: 'POST' }).catch(() => null);
      const answer = res && (await res.json().catch(() => null));
      if (!answer?.sync || answer.sync.running) await waitForRunningSync(current);
      await load(current);
    } catch {
      if (current === run.current) setLoadFailed(true);
    } finally {
      if (current === run.current) setSyncing(false);
    }
  }, [load, waitForRunningSync]);

  const start = useCallback(async () => {
    const current = run.current;
    try {
      const latest = await load(current);
      if (latest && (latest.sync.due || latest.sync.running)) await sync();
    } catch {
      if (current === run.current) setLoadFailed(true);
    }
  }, [load, sync]);

  useEffect(() => {
    if (!enabled) return undefined;
    // The short delay means React's development double-mount starts only one sync.
    const timer = setTimeout(start, 0);
    return () => {
      clearTimeout(timer);
      run.current += 1;
      setSyncing(false);
    };
  }, [enabled, start]);

  const value = useMemo(
    () => ({ metrics, students, loadFailed, syncing, sync, reload: start, lmsName }),
    [metrics, students, loadFailed, syncing, sync, start, lmsName]
  );
  return <SchoolDataContext.Provider value={value}>{children}</SchoolDataContext.Provider>;
}

export const useSchoolData = () => useContext(SchoolDataContext);
