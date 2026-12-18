import { readBattleReport, recordingKey, updateBattleReports } from './reportStore.js';
import { fleetIndex } from './fleetReport.js';
import { battleClips } from './highlights.js';
import { createReplayWorldInstance, rebuildBattleReport } from './battleReport.js';
import { isLegacyReplay } from './replay.js';

let activeJob;
let workerURL;
let workerUnavailable = false;
const pendingReports = new Map();
const visibleReports = new Map();

function startWorker() {
  if (typeof dropletBundle === 'undefined') {
    return new Worker(new URL('./core/reportWorker.js', document.baseURI), { type: 'module' });
  }
  workerURL ??= URL.createObjectURL(new Blob(['(', dropletBundle.toString(), ')();'], { type: 'text/javascript' }));
  return new Worker(workerURL);
}

async function simulateReport(job) {
  const { rec, controller } = job;
  const progress = value => job.onProgress?.(value);
  if (!workerUnavailable) {
    try {
      return await new Promise((resolve, reject) => {
        const worker = startWorker();
        controller.signal.onabort = () => resolve(null);
        job.worker = worker;
        worker.onerror = e => { e.preventDefault(); reject(new Error('Report worker unavailable')); };
        worker.onmessage = ({ data }) => {
          if (data.unavailable) resolve(null);
          else if (data.report) resolve(data.report);
          else progress(data.percent);
        };
        worker.postMessage(rec);
      });
    } catch {
      workerUnavailable = true;
    } finally {
      job.worker?.terminate();
    }
  }
  // If workers are blocked, only run explicit requests on the main thread.
  if (!job.onProgress || controller.signal.aborted) return null;
  return rebuildBattleReport(rec, progress, controller.signal);
}

function needsFleetUpgrade(report) {
  return report?.summary?.playerSide === 'fleet' && !report.summary.fleetIndex;
}

function runReportJob(rec, previous, onProgress) {
  const key = recordingKey(rec);
  if (activeJob?.rec.id === rec.id && activeJob.key === key && !activeJob.controller.signal.aborted) {
    if (onProgress) activeJob.onProgress = onProgress;
    return activeJob;
  }
  activeJob?.controller.abort();
  const job = { rec, key, onProgress, controller: new AbortController() };
  activeJob = job;
  job.done = simulateReport(job).then(result => {
    if (!result || job.controller.signal.aborted) return null;
    // An earlier report already has the original career and daily context.
    const report = previous || result;
    if (previous) {
      report.checkpoints = result.checkpoints;
      if (needsFleetUpgrade(previous)) {
        report.summary = result.summary;
        report.clips = result.clips;
      }
    }
    updateBattleReports(rec, report);
    return report;
  }).finally(() => {
    if (activeJob === job) activeJob = null;
  });
  return job;
}

export async function loadBattleReport(rec, onProgress, signal) {
  const report = await readBattleReport(rec);
  if (signal.aborted) return null;
  pendingReports.delete(rec.id);
  visibleReports.delete(rec.id);
  // Old cached hunt highlights included the opponent's last breakout.
  if (report?.summary?.playerSide === 'droplet') report.clips = report.clips.filter(c => c.kind !== 'escape');
  // Legacy hunt reports include named impacts, but not the IDs for replay focus.
  if (report?.summary?.playerSide === 'droplet' && !report.summary.fleetIndex) {
    report.summary.fleetIndex = fleetIndex(createReplayWorldInstance(rec), report.summary.replay.escapeEvents);
  }
  if (isLegacyReplay(rec)) {
    if (report) return report;
    throw new Error('Legacy replay report unavailable');
  }
  const upgrade = needsFleetUpgrade(report);
  if (report?.checkpoints && !upgrade) return report;
  const job = runReportJob(rec, report, report ? null : onProgress);
  if (upgrade) {
    // Old caches already know each exit. Resolve immutable names and fleets
    // immediately, without claiming to know the time of a missing flagship.
    const index = fleetIndex(createReplayWorldInstance(rec), report.summary.replay.escapeEvents);
    const summary = { ...report.summary, fleetIndex: { ...index, boats: null } };
    const clips = battleClips({}, summary, rec.exactTicks || rec.totalTicks);
    return { ...report, summary, clips, get checkpoints() { return report.checkpoints; }, upgrade: job.done };
  }
  if (report) return report;
  signal.addEventListener('abort', () => job.controller.abort(), { once: true });
  const result = await job.done;
  if (!result && !signal.aborted) throw new Error('Cannot restore report');
  return result;
}

// One simulation at a time. A click on the current item joins its work, and
// a different selection immediately takes precedence over speculative work.
export function queueReports(records, visible = false) {
  if (visible) visibleReports.clear();
  const queue = visible ? visibleReports : pendingReports;
  for (const rec of records) if (rec?.id) queue.set(rec.id, rec);
}

export function forgetQueuedReport(id) {
  pendingReports.delete(id);
  visibleReports.delete(id);
  if (activeJob?.rec.id === id) activeJob.controller.abort();
}

let reading = false;
export async function warmNextReport(idle) {
  if (!idle) {
    if (!activeJob?.onProgress) activeJob?.controller.abort();
    return;
  }
  const queue = visibleReports.size ? visibleReports : pendingReports;
  if (reading || activeJob || !queue.size) return;
  reading = true;
  const rec = queue.values().next().value;
  try {
    if (isLegacyReplay(rec)) {
      pendingReports.delete(rec.id);
      visibleReports.delete(rec.id);
      return;
    }
    const report = await readBattleReport(rec);
    if (activeJob || queue.get(rec.id) !== rec) return;
    if ((!report?.checkpoints || needsFleetUpgrade(report)) && !workerUnavailable) {
      const job = runReportJob(rec, report);
      await job.done;
      if (job.controller.signal.aborted) return;
    }
    pendingReports.delete(rec.id);
    visibleReports.delete(rec.id);
  } finally {
    reading = false;
  }
}
