# Smarttingo Desktop (Tauri + Rust)

Native desktop edition of **Smarttingo**, built with **Tauri v2**, a **Rust** backend (`src-tauri/`), and a **React + TypeScript + Vite** UI (`src/`) matching Smarttingo's brand palette (`#0F5257`, `#C8F3F0`, `#8DBFAF`), light/dark themes, and full feature set:

- **Tasks**: Categories, `Today` & `Completed` filters, priorities (`None` / `Low` / `Medium` / `High`), pinning, subtasks, recurring tasks (`daily`, `weekly`, `monthly`, `yearly`), AI Smart Fill, and `success.mp3` completion sound.
- **Calendar**: 7-day interactive strip + hourly schedule grid projecting recurring task occurrences.
- **Smarttingo AI**: Goal breakdown & task planner powered by Gemini / DeepSeek (or deterministic offline breakdown) with 1-click task import.
- **Habits**: Today's Habits summary banner, `All` / `Today` / category filters, Month (grid) & Year (52-week heatmap) views, circular progress check-in with Undo, and Habit Detail modal (streaks, best streak, monthly completion %, weekly schedule).
- **Focus Timer**: Interactive 60-minute rotary Pomodoro dial, presets (`5m`–`60m`), completion celebration (`done.mp3`), and Focus XP tracking.
- **Emergency Mode**: Brain-dump / stuck-task selector → single ≤10 min imperative micro-action → dark extreme-focus countdown.
- **Insights Dashboard & Profile**: Task/Habit/Focus analytics, Dark Mode, and **AI Agent & MCP Connect** (sticky MCP prompt bar + `MCP` top-bar pill with step-by-step setup, ready-to-copy agent prompt, guest/account sync, and key rotation).

## Development & Build

```bash
cd Desktop
npm install
npm run tauri dev
```

To run the Rust backend unit tests:

```bash
cd Desktop/src-tauri
cargo test
```

> **Note on Linux disk-limited `/home`**: If `/home` is low on space, set `CARGO_TARGET_DIR=/var/tmp/smarttingo-desktop-target` before `cargo test` or `npm run tauri build`.
