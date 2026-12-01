# HelioMind frontend — motion/UI update

This update preserves the existing React Router routes, authentication handlers, API hooks, data services, chart logic, and forms.

## UI changes
- Added an IntersectionObserver-based reveal system for scroll and route content.
- Added restrained page entrance, card hover lift, button feedback, sidebar active/hover motion, and image hover treatment.
- Redesigned the shared AuthLayout used by Login/Register/password screens with the HelioMind olive/lime editorial split-screen look.
- Added reveal hooks to shared page headers, metric cards, and section cards.
- Updated sidebar wordmark styling.

## Install and run
From this folder:
```bash
npm install
npm run dev
```

## Notes
- Existing `src/index.css` design tokens and Tailwind palette are preserved.
- Motion respects `prefers-reduced-motion`.
- This archive contains source files; run `npm run build` after installing dependencies to regenerate `dist/`.
