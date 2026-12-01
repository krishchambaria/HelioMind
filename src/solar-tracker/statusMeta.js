export const connectionMeta = {
  connected: { label: 'Connected', tone: 'emerald' },
  disconnected: { label: 'Disconnected', tone: 'red' },
  device_error: { label: 'Device Error', tone: 'red' },
  no_data: { label: 'No Data Available', tone: 'muted' },
};

export const stateMeta = {
  idle: { label: 'Idle', tone: 'muted', level: 0 },
  tracking: { label: 'Tracking', tone: 'emerald', level: 1 },
  moving: { label: 'Moving', tone: 'cyan', level: 2 },
  error: { label: 'Fault', tone: 'red', level: 3 },
};

export const modeLabel = { automatic: 'Automatic', manual: 'Manual' };
