export const connectionMeta = {
  connected: { label: 'Connected', tone: 'emerald' },
  disconnected: { label: 'Disconnected', tone: 'red' },
  sensor_error: { label: 'Sensor Error', tone: 'red' },
  no_data: { label: 'No Data Available', tone: 'muted' },
};

// HARDWARE is only shown when the backend reports a verified, connected hardware source.
export function sourceMeta(status) {
  if (!status) return { label: 'Unknown source', tone: 'muted' };
  if (status.source === 'hardware' && status.connection === 'connected') return { label: 'HARDWARE', tone: 'emerald' };
  return { label: 'Not Connected', tone: 'muted' };
}
