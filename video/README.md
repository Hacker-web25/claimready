# Pitch video pipeline

Builds `claimready-pitch.mp4` (2:22, 1920x1080, 30 fps, no audio) for the Startup Series
Round 2 submission. The voiceover is recorded separately against the cue sheet.

```
python3 render_slides.py   # deck slides + the three video-only slides -> PNG
python3 captions.py        # lower-third caption overlays -> PNG
python3 record.py          # three Playwright screen recordings of the prototype
bash    build.sh           # encode each scene, concat to the final file
```

Needs ffmpeg, Playwright with Chromium, and the Inter / Sora / Manrope / JetBrains Mono
woff2 files under `fonts/` (fetched with `npm pack @fontsource/<name>`). Paths in the
scripts assume a scratch directory; adjust before running elsewhere.

`slides/` holds the three slides that exist only for the video: market validation,
execution roadmap, and a closing slide that says a working prototype exists. The Round 1
deck is unchanged.
