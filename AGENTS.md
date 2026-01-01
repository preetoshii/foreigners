# Agent Guidelines

> Concise instructions for AI coding assistants working on Foreigners.

## Project

**Foreigners** — A lo-fi sitcom engine. Scripts (FSL) → Parser → Timeline → Studio → Export.

## Structure

```
studio/              # Main React app (Previewer, future: Shot Composer)
  index.html         # React entry point
  package.json       # Dependencies
  vite.config.js     # Build config
  src/               # React components
    App.jsx
    previewer/       # Previewer tab
    components/      # Shared components
    hooks/           # Custom hooks
  core/              # Vanilla JS engine (shared)
    canvas-renderer.js
    audio-manager.js
    video-manager.js
    timeline-generator.js
  utils/             # Vanilla JS utilities
    config.js
    seeded-random-utility.js

tools/               # CLI/build tools
  parser/            # FSL → JSON events
  generate-manifest.js

shots/               # Shot type configs (OTS, etc.)
episodes/            # .episode script files
assets/              # characters/{name}/states/{state}/audio|video/
launchpad/           # Specs and principles (detailed docs)
docs/                # FSL syntax, other docs
```

## Commands

```bash
# Start Studio (from project root)
npm start
# Open: http://localhost:4242/

# Or manually
cd studio && npm run dev

# Production build
npm run build

# Regenerate asset manifest
node tools/generate-manifest.js
```

## Guiding Dev Principles (use as guidance, not gospel)

1. **Justify existence** — Build only what serves the goal. No "just in case."
2. **Chosen flexibility** — Hardcode unless you can name the future change.
3. **Deepen, don't multiply** — Extend existing > create parallel.
4. **Know the whole** — Understand connections before changing parts.
5. **Always works** — Missing assets limit options, never block.
6. **Additive only** — Never break old content.
7. **Speed to interesting** — Early wins > perfect architecture.
8. **Constraints as style** — Limitations are the aesthetic.

## Git Workflow

**Don't auto-commit EVERY turn.** Instead:
- Commit at meaningful progress points, or before a change that could be dangerous (feature complete, bug fixed, refactor done, before big change)
- Use clear commit messages: `feat:`, `fix:`, `refactor:`, `docs:`

## Allowed Without Asking

- Read/search files
- Run local dev server
- Run lints, format code
- Make code changes discussed in conversation

## Never Do

- **Browser automation** — Don't use browser tools to test the app. The user will test manually.

## Ask First

- `git commit` / `git push`
- Install new packages
- Delete files
- Major refactors affecting multiple systems
- Creating new top-level directories
