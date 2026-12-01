import { getTrackerHistory, getTrackerPosition, getTrackerStatus } from '../services/trackerService';
import { usePolledSections } from './usePolledSections';

const POLL_MS = 5000;

const FETCHERS = {
  status: (t, s) => getTrackerStatus(t, s),
  position: (t, s) => getTrackerPosition(t, s),
  history: (t, s) => getTrackerHistory(t, { limit: 60 }, s),
};

export const useTrackerLive = () => usePolledSections(FETCHERS, POLL_MS);
