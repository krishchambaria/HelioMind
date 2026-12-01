// Tiny in-app event so the Dashboard's Latest Prediction refetches as soon as a prediction has been saved,
// without passing state between pages. The event carries no data: listeners always re-read the saved record
// from the backend, so what is shown is what was actually stored.
const listeners = new Set();

export const onPredictionSaved = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const notifyPredictionSaved = () => listeners.forEach((fn) => fn());
