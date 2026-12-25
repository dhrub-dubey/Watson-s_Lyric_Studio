# Watson’s Lighted Keys — Lyric Studio

A local-first editor for timed lyrics. Video editing, SRT/TXT, built-in fonts and video export work without an account. Custom fonts and cloud transcription require verified Supabase accounts. Font files stay in IndexedDB. The service receives a font fingerprint. Only Generate sends audio to Supabase and Groq. See [team testing](TEAM.md).

## Run locally on Windows

1. Extract this ZIP and open the project folder in VS Code.
2. Run `npm run dev` (requires Node.js), then open http://localhost:5173.
   Alternatively use VS Code Live Server on `dist/index.html`. Use localhost or HTTPS rather than a file:// URL for persistent fonts.
3. Import your MP4 and SRT. Edit any caption’s Start/End boxes (seconds, MM:SS.mmm or HH:MM:SS.mmm). Drag a caption clip to move it without changing its duration, or drag either edge to trim. Pinch the trackpad or Ctrl + mouse wheel over the timeline to zoom. Use the magnifier buttons, slider or Fit as alternatives. Horizontal scrolling pans the timeline.
4. Import your TTF/OTF, adjust font and letter, word and line spacing, drag lyrics in the preview, and save a named preset. Drag the caption toward either centre guide until it turns gold. Move farther to release it, or hold Alt for free placement. The Placement panel lets you toggle snapping or keep the guides visible between drags. Guides appear only in the editor.
5. Export MP4 with the default 2K (1440p QHD) / 60 fps or choose another resolution from 480p to 4K, frame rate, video/audio bitrate, and available codec. Frame-accurate mode encodes each frame individually, and defaults to keeping compatible source audio.
6. Keep the tab open until export finishes. The compatibility mode uses real-time recording and may drop frames on slower devices.

## Deploy to Vercel

Push the project folder to a GitHub repository, then Vercel > Add New Project > import that repository. Framework preset: Other. Build command: `npm run build`; output directory: `dist`. The included vercel.json sets these values. The frontend uses the project URL and public key in dist/studio.js. The separate Supabase backend needs its own secret for Groq. Or use `npx vercel` in this folder.

## Export compatibility

Use an up-to-date desktop Chrome or Edge on Windows. Frame-accurate mode uses WebCodecs and the bundled Mediabunny library to decode, process, and encode locally. It preserves the source aspect ratio and can upscale to the selected output resolution (2K means 2560 × 1440 for 16:9). A source with fewer frames than the selected rate repeats frames; it is not motion interpolation. The actual encode time depends on the hardware, source and settings. The encoder checks source and output codec compatibility before rendering, and the Auto codec prefers H.264 for MP4. When the source audio codec is compatible and Keep original is selected, the app allows copying its encoded audio packets; otherwise it encodes compatible audio. Explicit bitrate choices transcode audio. The real-time compatibility mode uses MediaRecorder and may deliver fewer frames than the target. WebM is an explicit fallback.

Large exports use browser memory to buffer the final file, and resource limits can affect long/high-resolution videos. Keep the browser open. Presets and imported fonts are local to the origin; back up your font files. SRT markup is stripped so the global style applies consistently. The original video is never uploaded. Mediabunny is bundled locally, with its MPL-2.0 license and source location in dist/vendor. See [Mediabunny](https://mediabunny.dev/).


## Tests

`npm test` validates SRT parsing, overlapping/timed cues, offset and export round-trips. `npm run build` checks JavaScript syntax and runs these tests.

## Timeline editing

Use Add music or drop audio files on the timeline. Each recording gets its own waveform, start time, volume and mute control. MP3 and WAV are suitable for testing. Drag a waveform or video horizontally, or enter the start in seconds. Track mute applies to export. The speaker button only silences the preview. The project runs to the end of the last clip or lyric, with a dark canvas outside the video. Remove an overlong guide track before exporting if you don't want its full length.

Drag across the narrow strip above the lyrics, or Alt-drag over clips. Shift-click selects a range. Ctrl/Cmd-click toggles clips. Select all lyrics or Ctrl/Cmd+A selects everything outside text fields. Drag a selected clip to move the group, Escape to cancel a drag. Clear the selection to trim individual edges. Caption timing changes persist in Save SRT.

Audio to lyrics can transcribe a separate recording at its timeline start. Subsequent clip moves are independent, so move the captions as a group to match. Mixing uses decoded audio in browser memory. Use frame-accurate export for precise timing and keep the tab visible during compatibility export.

## Cuts, mixing and history

Select a video, audio or lyric clip and scrub the time ruler. S or Ctrl+B splits at the playhead. Without a selection, Split all cuts every intersecting clip. Split lyrics keep their text in both halves for editing. Delete or Backspace removes the selection without closing the gap. Move or trim adjacent pieces to close it. Pieces sharing a track cannot overlap. Left and right arrows step by the chosen export frame interval, or by a second with Shift.

Track speaker buttons and mixer mutes preserve the volume slider. Changes apply to every piece on that track, including video audio. The transport speaker affects preview only. Audio to lyrics still sends the selected original source recording, including trimmed or muted areas, and maps returned captions onto the retained sections.

Use the top Undo and Redo buttons, Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y. History keeps up to 40 project edits in the current tab, including imports, mixer changes, timing, cuts, style and placement. Text fields use native text undo while typing. History clears on reload and does not reverse cloud requests, downloads or saved preset library changes.
