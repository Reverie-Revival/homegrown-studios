# Homegrown Studios

A free, browser-based multitrack music recorder, built by James and his son as a family and homeschool project. He records parts one at a time (drums, guitar, vocals, anything) and stacks them into a song. It runs on the Mac (Chrome) and the iPad (Safari) with no recurring cost.

## Why this exists

The son wanted to record music by layering parts, but GarageBand was too complicated for him. Homegrown Studios keeps only what he actually uses, and every control is labeled in plain words. Building it ourselves means it gets shaped around how he works, and he sees how a real app comes together.

## Who this is for

- Primary user: James's son, a kid musician, not a technical user.
- Devices: Mac (Chrome) and iPad (Safari, added to the Home Screen). Must work with touch as well as mouse.
- Recording setup: built-in mic or a simple USB interface, with wired headphones (Bluetooth adds latency).

## Core design principles

1. **No confusing controls.** Every button says what it does in words (no "M"/"S" abbreviations). Prefer one obvious way to do something.
2. **Any audio is just a "part".** There are no fixed instrument tracks. Each recording becomes a block on a timeline that he names, colors, and drags anywhere in the song.
3. **Record over what's already there.** Recording always plays the existing song along with a metronome and a 1-2-3-4 count-in.
4. **Kid-proof destructive actions.** Deleting asks "Sure?" first. Never lose a recording without an explicit action.

## What exists today (v0, a single index.html)

- Timeline with a bar/beat ruler, rows ("lanes"), and a playhead. Click the timeline to move the playhead.
- 🔴 Record at the playhead: count-in, existing parts play along, a new part lands in the first free row.
- Parts can be dragged left/right (snap to beat, toggleable) and up/down between rows.
- A "Move along the song" slider under the timeline scrolls left/right (always visible, finger-sized); it grows as the song gets longer.
- Selected-part panel: name, 8 color swatches, volume, Mute, Copy (duplicate right after), Delete. Volume shows as a % and the waveform on the part gets taller/shorter live.
- Main bar: Play/Stop (spacebar too), ⏮ Start, BPM, and a "⚙ More settings" button. Behind it (hidden by default): Metronome, Count-in, Snap to beat, Zoom, mic meter and the Timing fix slider.
- 📂 Add a sound file (decodes MP3/WAV/M4A into a part).
- Autosave to the device (IndexedDB): after every change; on open, "Continue your song" or "Start a new song" (asks Sure?); a "New song" button (asks Sure?) in the Sounds card.
- 💾 Save song as WAV (offline mixdown, muted parts excluded).
- Recording uses Web Audio: getUserMedia (echo cancellation, noise suppression and auto gain all off) → ScriptProcessorNode capture → trimmed to the downbeat using the AudioContext clock, plus the latency offset.

## Known gaps / likely next steps

- Songs now save themselves on the device (IndexedDB, one song per device). Not yet tested on a real iPad (Safari may clear site data after a week of non-use unless the app is on the Home Screen). Multiple named songs would be a later step.
- Cut and Glue (like trim, on the selected part): tap the selected part (or the ruler) to put the white line there; a ✂ appears on the part at the line (and a ✂ Cut button) and cuts it in two. 🔗 Glue (pill on the part showing ◀ or ▶, and a button) joins the selected part to the part right beside it in the same row (closest one, left or right; a tie goes right); the second part slides to touch the first, so gaps close. Two halves of one recording rejoin losslessly; anything else is merged into a new sound (volumes baked in). Parts in other rows can't be glued (Jim found a pick-any-part glue mode "weird" and asked to go back to this). To remove a bad bit: cut twice, Delete the middle piece, Glue the outer pieces.
- ↩ Undo / ↪ Redo (also Ctrl/Cmd+Z, +Shift for redo): up to 40 steps covering recording, adding/copying, move, trim, cut, glue, delete, rename, colour, volume, mute, speed, New song. Snapshots keep sound references (not copies), so deleted recordings stay in memory until they fall off the stack.
- Trimming: the selected part always shows two white handles (no button); drag them to cut the start or end. Non-destructive, autosaved. No splitting a part in two yet.
- Not yet tested on a real iPad (touch dragging, iOS mic routing, Safari audio quirks).
- ScriptProcessorNode is deprecated; consider moving to an AudioWorklet once things are stable.
- The latency slider is manual; an automatic calibration ("clap test" or loopback) would help.
- Code is one file; split into modules (css/, js/) once it grows.

## Explicitly out of scope (for now)

- Accounts, cloud sync, sharing to other people, a social feed.
- Software instruments, MIDI, effects plug-ins, mastering.
- Paid services or anything with a recurring cost.

## Architecture

- **Pure client-side HTML/CSS/JS**, no build step, no framework, no server. Everything runs in the browser.
- **Hosting**: GitHub Pages from `Reverie-Revival/homegrown-studios` (public repo; Pages requires it on the free plan). The mic requires HTTPS, which Pages provides.
- **Running the tests**: `cd tests && PATH=~/.local/node/bin:$PATH npx playwright test` (Node 22 lives in `~/.local/node`, no Homebrew; first time only: `npm install` then `npx playwright install chromium`). Tests are in `tests/*.spec.js` and serve the app on localhost:8123 themselves.
- **Testing**: Playwright with Chromium's fake mic (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`) for automated click-through tests. Always confirm by hand on the iPad before calling an iPad feature done.

## Working agreements

- Keep the UI simple enough for a kid. If a feature adds a control, ask whether it can be made automatic instead.
- Make small, testable changes. Commit with clear messages and push so the live site updates.
- When unsure what he'd want, ask James rather than guess.

## iPad / layout notes (added 2026-12-05)

- The page is one screen: header, controls, timeline (takes all spare height; empty rows fill it), "Move along the song" slider, then a compact bottom strip. Tests in `tests/layout.spec.js` check there is no up/down scrolling on Mac and iPad sizes.
- Mic is opened only while recording and closed afterwards (no mic light, normal playback volume); it is replaced if unplugged. `navigator.audioSession` is set to "playback" normally and "play-and-record" while recording.
- Audio interruptions (call, Siri, screen lock, app hidden) stop playback/recording with a clear message. A `DynamicsCompressor` limits the live mix; the WAV export turns the whole song down if it would clip.
- On touch screens, saving shows a green button that opens the share sheet (Save to Files) with the WAV, falling back to a normal download.
- Home Screen files: `manifest.webmanifest`, `icons/` (made locally, not downloaded). Try-out steps for Jim: `docs/ipad-test-checklist.md`.
- Still unverified on a real iPad: Safari's `playbackTime` handling (there is a clock fallback), the share sheet, touch dragging.
