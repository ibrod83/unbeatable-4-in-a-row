# 4 in a Row Architecture Decisions

This document is the short future-session reference for the main architectural decisions in this MVP.

## Core Boundary

- The app is frontend-only. There is no backend, login, auth, online multiplayer, or persisted match history.
- Game rules live in `src/game-core`, not in React components.
- AI logic lives in `src/ai`, not in React components or controller UI code.
- Runtime orchestration lives in `src/controller/GameController.ts`.
- React components only render snapshots and dispatch commands.

## Game State

- `GameState` is immutable from the caller's point of view.
- Moves are applied through `applyMove(state, column)`.
- Win, draw, legal move, and turn logic are computed by pure TypeScript functions.
- UI must not compute legal moves, winners, turn switching, or starter resolution.
- The controller snapshot includes `legalMoves` so the UI can disable columns without importing rule logic.

## React Integration

- The controller exposes `getSnapshot()`, `subscribe(listener)`, and command methods.
- React connects through `src/hooks/useGameController.ts` using `useSyncExternalStore`.
- React should not mirror controller-owned game state in component state.
- Component state is acceptable only for local form inputs, such as setup selections before `startGame`.

## Player Model

- Red and Yellow independently have a `PlayerConfig` selecting a human or AI. Two humans share one board. Two AIs alternate automatically using their respective difficulty levels.
- If the resolved starter is AI, the controller schedules the opening AI move automatically.
- Mixed games use You and AI. Two humans appear as Player 1 (red) and Player 2 (yellow). Two AIs appear as Red AI and Yellow AI. Matching roles have a visible turn announcement.
- Changing players pauses the controller, blocks board input and invalidates pending AI work. Applying or canceling resumes the same position. Restart uses the applied settings and resolves the starter again.
- The starter label shows the resolved opening color and whoever currently controls it. A role or effective difficulty change after the first move makes the match ineligible for the personalized AI victory share.

## Starter Selection

- Supported start modes are `red`, `yellow`, and `random`.
- The red AI starts on `very_hard` by default, and the human plays yellow. Choosing different controllers preserves the selected starting color.
- Random starter resolution happens once in the logic/controller layer.
- The UI displays the resolved starter but does not calculate it.
- Dice behavior is intentionally out of scope.

## AI

- AI uses minimax with alpha-beta pruning for `easy`, `medium`, and `hard`.
- `very_hard` uses a worker-backed WASM solver with bitboards, negamax, alpha-beta pruning, a transposition table, and an embedded opening book.
- If the worker-backed solver cannot run, `very_hard` falls back to minimax depth 7.
- The controller accepts AI move choosers that return either a column number or a promise-like column result.
- Each AI turn has a unique token. Pausing, restarting and leaving invalidate pending timers and abort solver requests, so late callbacks cannot move or publish errors in a resumed match.
- Difficulty mapping:
  - `easy`: minimax depth 2 with center-column move ordering.
  - `medium`: minimax depth 3 with center-column move ordering.
  - `hard`: minimax depth 7 with center-column move ordering.
  - `very_hard`: strong solver, with minimax depth 7 as fallback.
- AI functions must stay pure and framework-independent.

## i18n and RTL

- The app uses bundled `i18next` and `react-i18next` resources.
- Bundled languages are English, Hebrew, and Thai.
- Initial language is auto-detected via `i18next-browser-languagedetector` (client-side signals only, no IP); `supportedLngs` restricts detection to bundled languages, with English as the fallback. User selection persists in `localStorage`.
- On language change, the app updates:
  - `document.documentElement.lang`
  - `document.documentElement.dir`
- Direction comes from `i18n.dir(language)`.
- Surrounding UI follows LTR/RTL direction.
- The 4 in a Row board is explicitly rendered with `dir="ltr"` so locale direction does not remap column indexes.

## Styling

- Tailwind CSS is the styling layer.
- Use mobile-first utilities.
- Prefer logical spacing and direction-safe utilities for multilingual UI.
- Keep the UI simple, modern, and functional; avoid decorative effects that complicate the game surface.

## Routing

- The app uses `react-router-dom` (`BrowserRouter`) with `/` for setup, `/play` for an active in-memory game, and `/accessibility` for the Hebrew accessibility statement.
- `App.tsx` is split into a top-level `<Routes>` shell and an inner `GameApp` component. The `/accessibility` route renders `AccessibilityPage` standalone (no game header, no language switcher); everything else renders `GameApp`.
- Within `GameApp`, the controller's `phase` remains the source of truth. Starting a game calls `controller.startGame(setup)` and then navigates to `/play`; `GameScreen` renders only when the route is `/play` and the controller is already in `playing` phase.
- `/play` is a browser-history affordance, not a restorable or shareable match URL. Direct `/play` visits and forward navigation after the game was reset are replaced back to `/`, so browser Forward does not revive a discarded game.
- Pressing browser Back from `/play` returns to `/` and resets the controller to setup. The in-game "Back to setup" controls use the same route-back path, so they do not leave an extra duplicate setup entry in history.
- Navigating between `/accessibility` and the game routes mounts/unmounts `GameApp`, which resets the controller. This matches the previous full-page-reload behavior of the static accessibility page.
- `AccessibilityPage` overrides `<html lang>`/`<dir>` to Hebrew/RTL on mount regardless of the active UI language, since the accessibility statement is Hebrew-only.
- `vercel.json` configures an SPA fallback rewrite so cold hits on `/accessibility` (and any other unknown path) serve `index.html` instead of 404ing on Vercel. Vite's dev server provides the equivalent fallback automatically in local development.

## Network and Caching

- Gameplay requires no network calls; all game logic, AI, and translations run client-side.
- Static assets are served from the CDN with content-hashed filenames.

## Testing Expectations

- Core game behavior is covered by unit tests.
- AI tactical behavior is covered by unit tests.
- Controller turn flow is covered by unit tests.
- i18n/RTL behavior is covered by React tests.
- Important invariant: board column mapping must stay stable in RTL.

## Dependency Boundary

- Runtime dependencies are limited to React, i18n, UI icons, and the local WASM 4 in a Row solver.
- Build/test tools live in `devDependencies`.
- `npm audit --omit=dev` should remain clean for runtime dependencies.
