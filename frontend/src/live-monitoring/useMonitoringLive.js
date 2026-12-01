import { getCurrentReading, getMonitoringStatus, getReadingHistory } from '../services/monitoringService';
import { usePolledSections } from './usePolledSections';

const POLL_MS = 15000; // matches the backend's ThingSpeak sync interval
const CHART_POINTS = 60;

const FETCHERS = {
  current: (t, s) => getCurrentReading(t, s),
  status: (t, s) => getMonitoringStatus(t, s),
  chart: (t, s) => getReadingHistory(t, { limit: CHART_POINTS }, s),
};

export const useMonitoringLive = () => usePolledSections(FETCHERS, POLL_MS);
