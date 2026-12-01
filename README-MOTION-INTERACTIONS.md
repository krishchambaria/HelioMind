# HelioMind motion and interaction update

This update adds motion to the existing React frontend while keeping its current routes, API hooks, Supabase auth flow, forms, and chart data sources.

## Included

- GSAP route entrance and ScrollTrigger reveals for the landing page and authenticated pages.
- Animated numeric metric values in the shared `MetricCard` component. Non-numeric values such as `—`, `N/A`, `Automatic`, and `Manual` remain text.
- Live Monitoring energy-flow graphic that activates only when the current measured power is positive; it displays the actual supplied wattage and explicitly labels the graphic as a visual aid.
- Interactive Three.js dual-axis solar tracker visualization on the Solar Tracker page. Dragging orbits the camera only; it does not send hardware commands. The panel angles follow reported telemetry when available. Without telemetry, the scene is explicitly labelled illustrative.
- Updated split-screen authentication layout, shared by login, registration, and password recovery screens.
- Theme-aligned hover, focus, and reduced-motion styles using the existing HelioMind olive/lime palette.

## Install and run

From the frontend project root (the folder containing `package.json`):

```bash
npm ci
npm run dev
```

Production build:

```bash
npm run build
```

Keep your existing `.env` file and backend configuration. No new paid services or packages are required; GSAP and Three.js were already dependencies in the supplied `package.json`.

## Notes

- Sensor readings, prediction results, and tracker positions continue to come from the existing hooks/services. No synthetic live readings or prediction values are added.
- Metric card count-up is a presentation animation of the supplied value, not a new measurement.
- The tracker scene is a procedural visualization, not a CAD-accurate hardware model.
- The previous `dist/` directory was removed from this source bundle because it contained an older compiled build. Run `npm run build` to regenerate it from the updated source.
