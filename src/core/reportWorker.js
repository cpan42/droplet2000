import { rebuildBattleReport } from './battleReport.js';

// This entry runs both as a development module and in the offline bundle.
if (typeof document === 'undefined') {
  self.onmessage = async ({ data: rec }) => {
    try {
      const report = await rebuildBattleReport(rec, percent => self.postMessage({ percent }));
      self.postMessage({ report });
    } catch {
      self.postMessage({ unavailable: true });
    }
  };
}
