import {
  effectiveAttendanceCount,
  wordDigestSessionCount,
  type V2AttendanceEntry
} from '$lib/v2-attendance';

export function summarizeServiceReport(entries: V2AttendanceEntry[]) {
  const sessions = entries.flatMap((entry) => entry.wordDigestSessions);
  const firstTimers = sessions.filter((session) => session.wordDigestClass === 'first-timers');

  return {
    attendance: entries.reduce((total, entry) => total + effectiveAttendanceCount(entry), 0),
    wordDigest: sessions.length
      ? sessions.reduce((total, session) => total + wordDigestSessionCount(session), 0)
      : null,
    firstTimers: firstTimers.length
      ? firstTimers.reduce((total, session) => total + wordDigestSessionCount(session), 0)
      : null
  };
}

export function serviceBreakdown(entries: V2AttendanceEntry[], service: 'mid-week' | 'friday') {
  const groups = new Map<
    string,
    {
      label: string;
      count: number;
      location?: string;
      group?: V2AttendanceEntry['group'];
      serviceName?: string;
    }
  >();

  for (const entry of entries) {
    const key =
      service === 'mid-week' ? JSON.stringify([entry.location, entry.group]) : entry.serviceName;
    const item =
      groups.get(key) ??
      (service === 'mid-week'
        ? { label: entry.location, count: 0, location: entry.location, group: entry.group }
        : { label: entry.serviceName, count: 0, serviceName: entry.serviceName });

    item.count += effectiveAttendanceCount(entry);
    groups.set(key, item);
  }

  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}
