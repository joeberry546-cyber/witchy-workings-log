# Alyssa's Witchy Workings

Private spell and working log ("my digital grimoire"). Plain HTML, CSS and JS with no build step.
Uses the same Supabase project and login as the Database editor.

## Files
- `index.html`: the page shell (sign-in, home screen with the hero, a placeholder for each section).
- `styles.css`: all styles. Colors are named variables at the top, so a theme is a different set of values.
- `app.js`: sign-in and sign-out, the home links, and simple routing (`#/workings`, `#/supplies`, and so on).
- `config.js`: the Supabase project URL and publishable key. The secret and service_role keys must never go in here.

## Status
Stage 1 (the shell) only. The sections Workings, Supplies, Mechanisms, Casting steps and Settings are placeholders.
Planned order: workings list, then the working tabs, then the management sections and themes.
The app icon is not made yet (no favicon or apple-touch-icon files).

## Running and deploying
- Open `index.html` through a local web server, or deploy to Netlify from GitHub (no build command; publish the folder as is).
- Sign in with the same email and password as the Database editor. Each website asks for a sign-in once.
- The page carries a `noindex` tag so search engines skip it.
