# Muxaro Berhampur Launch Build

Builds a 34-second, music-led edit from the real Muxaro UI captures. The edit uses warm score and intentionally leaves out synthesized narration. To add a real recorded voice, supply a 34-second 48 kHz WAV following [the voice direction and script](../../docs/video-production/BERHAMPUR_LAUNCH_FILM_BRIEF.md).

```powershell
python scripts/berhampur-launch/build_berhampur_launch.py --size 1080p
python scripts/berhampur-launch/build_berhampur_launch.py --size 4k
python scripts/berhampur-launch/build_berhampur_launch.py --size 1080p --voice C:\path\to\human-voice.wav
```

Override the source capture folder with `MUXARO_FILM_SCRATCH` or `--scratch`.

Outputs:

- `assets/animations/muxaro-berhampur-launch-1080p-en.mp4`
- `assets/animations/muxaro-berhampur-launch-4k-en.mp4`
- `apps/web/public/film/muxaro-berhampur-launch-web.mp4`
- `assets/animations/muxaro-berhampur-launch-poster.jpg`
- `assets/animations/muxaro-berhampur-launch-sheet.jpg`

Blender is not installed in this environment; no Blender render is claimed.
