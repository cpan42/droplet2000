// Full trajectories and event logs are large. Keep them out of localStorage,
// DDR1 links and ranking submissions. The compact replay remains the fallback.
import { COORDINATED_VERSIONS } from './world.js';

let reportDatabase;
// Keep a small working set. A full archive can contain 24 multi-megabyte reports.
const recentReports = new Map();
function rememberReport(id, key, report) {
  recentReports.delete(id);
  recentReports.set(id, { key, report });
  if (recentReports.size > 4) recentReports.delete(recentReports.keys().next().value);
  return report;
}
function openReportDatabase() {
  if (!globalThis.indexedDB) return null;
  if (!reportDatabase) {
    reportDatabase = new Promise((resolve, reject) => {
      const request = indexedDB.open('dd_battle_reports', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('reports');
      request.onerror = request.onblocked = () => reject(new Error('Report storage unavailable'));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        db.onclose = () => { reportDatabase = null; };
        resolve(db);
      };
    });
  }
  return reportDatabase;
}

// Imported files can reuse IDs. A report must belong to the same recording.
export function recordingKey(rec) {
  const key = [rec.seed, rec.playerSide, rec.difficulty, rec.exactTicks, rec.actions];
  // Preserve old cached reports and their local career / coach metadata.
  if (rec.summary?.scoreVersion > 1) key.push(rec.summary.scoreVersion, rec.summary.score);
  // Distinguish seeded layouts and cloud rules without invalidating older keys.
  if (rec.engineVer === 'V5.2' || rec.engineVer === 'V5.3' || rec.engineVer === 'V5.4' || COORDINATED_VERSIONS.includes(rec.engineVer)) key.push(rec.engineVer);
  return JSON.stringify(key);
}

export async function readBattleReport(rec) {
  const key = recordingKey(rec);
  const hit = recentReports.get(rec.id);
  if (hit?.key === key) return rememberReport(rec.id, key, hit.report);
  try {
    const db = await openReportDatabase();
    if (!db) return null;
    const request = db.transaction('reports').objectStore('reports').get(rec.id);
    const saved = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return saved?.key === key ? rememberReport(rec.id, key, saved.report) : null;
  } catch {
    return null;
  }
}

export async function updateBattleReports(rec, report, removed = []) {
  if (!report && !removed.length) return;
  for (const id of removed) recentReports.delete(id);
  const key = report && recordingKey(rec);
  if (report) rememberReport(rec.id, key, report);
  try {
    const db = await openReportDatabase();
    if (!db) return;
    const store = db.transaction('reports', 'readwrite').objectStore('reports');
    for (const id of removed) store.delete(id);
    if (report) store.put({ key, report }, rec.id);
  } catch {
    // Storage can be disabled, full or cleared. Rebuild on the next open.
  }
}
