# MUXARO — Product Film Editable Production Project

This folder contains the complete, deterministic, editable production pipeline for the 66-second **MUXARO** product films (**English SaaS Edition** and **Hindi Edition**).

## Deliverables

### English SaaS Edition (Dark Cinematic + CC0 Openverse BGM)
- **4K Master (3840 × 2160, 30 FPS, H.264 + Stereo AAC 256k)**: `assets/animations/muxaro-product-film-4k-en.mp4`
- **Web-Optimized MP4 (1920 × 1080, 30 FPS, `+faststart`)**: `apps/web/public/film/muxaro-film-en-web.mp4`
- **English Voiceover Master (48 kHz Stereo WAV)**: `assets/animations/muxaro-vo-en-master.wav`
- **Dark Cinematic Score & Mix (89 BPM B-minor felt piano + sub-bass + CC0 Openverse stems)**: `assets/animations/muxaro-score-dark-en.wav`, `assets/animations/muxaro-mix-en-master.wav`
- **Subtitles (English & Hindi)**:
  - WebVTT: `apps/web/public/film/muxaro-film-en-edition.en.vtt`, `apps/web/public/film/muxaro-film-en-edition.hi.vtt`
  - SRT + VTT copies: `assets/animations/muxaro-film-en-edition.*.srt`, `assets/animations/muxaro-film-en-edition.*.vtt`

### Hindi Edition (Crisp, Deep Voiceover)
- **4K Master (3840 × 2160, 30 FPS, H.264 + Stereo AAC 256k)**: `assets/animations/muxaro-product-film-4k-hi.mp4`
- **Web-Optimized MP4 (1920 × 1080, 30 FPS, `+faststart`)**: `apps/web/public/film/muxaro-film-web.mp4`
- **Custom Poster (1920 × 1080 WebP & JPEG)**: `apps/web/public/film/muxaro-film-poster.webp`, `apps/web/public/film/muxaro-film-poster.jpg`
- **Hindi Voiceover Master (48 kHz Stereo WAV)**: `assets/animations/muxaro-vo-hi-master.wav`
- **Audio Score & Final Mix**: `assets/animations/muxaro-score.wav`, `assets/animations/muxaro-mix-master.wav`
- **Subtitles (Hindi & English)**:
  - WebVTT: `apps/web/public/film/muxaro-film.hi.vtt`, `apps/web/public/film/muxaro-film.en.vtt`
  - SRT + VTT copies: `assets/animations/muxaro-film.*.srt`, `assets/animations/muxaro-film.*.vtt`

## Verified Live Workflows Filmed (`https://muxaro.vercel.app/`)
1. **Homepage & Quick Studio Box** (`/`): Universal file dropzone, Supported Services popover, 636-tool search & categories.
2. **Video Studio** (`/tools/video-compressor`, `/tools/video-trimmer`): `Discord (10 MB)` target preset & local WebAssembly FFmpeg stream-copy trim producing `sample_clip-trimmed.mp4`.
3. **PDF Studio** (`/tools/pdf`, `/tools/pdf/compress`): Sample PDF local WebAssembly compression (`760 ms · Browser Local`).
4. **Audio DAW** (`/tools/audio-editor`): Local Web Audio waveform decode (`48000 Hz`, `Peak -4.8 dB`, 10-band EQ).
5. **Image Studio** (`/tools/image`): Local WebP compression (`Output: 12.17 KB · 66% smaller`).
6. **Data & Dev** (`/tools/data/json-studio`): 100% Offline WASM JSON inspection.
7. **MUXARO Copilot** (`/ai`): `Sample Report PDF` + `/pdf-excel` -> `Run Steps` -> local completion & Download card.
8. **Privacy & Security** (`/docs/security`, `/` Privacy Architecture): Truthful hybrid breakdown (WebAssembly/WebGPU local vs. optional external/BYOK vs. Windows/Android companion apps).

## Re-rendering Pipeline
1. `python build_hindi_vo.py` — Synthesizes crisp, deep Hindi narration (`hi-IN-MadhurNeural`, `-10Hz` pitch, `-3%` rate + broadcast EQ/compression).
2. `python build_master_audio_and_subs.py` — Generates 96 BPM felt-piano & ambient electronic score, tactile UI SFX, sidechain-ducked `-14 LUFS` stereo mix, and `.vtt`/`.srt` subtitles for the Hindi edition.
3. `python build_english_vo_and_mix.py` — Synthesizes crisp SaaS English narration (`en-US-AndrewMultilingualNeural`, `-4Hz`, `+4%`) and writes synced English/Hindi captions (`muxaro-film-en-edition.*`).
4. `python build_dark_cinematic_en_edition.py` — Fetches verified CC0 Openverse cinematic/ambient stems (`slow_cinematic.mp3`, `parallel_universe.mp3`, `dark_drone.mp3`), layers them with an original 89 BPM B-minor Dark-inspired felt piano + sub-bass pulse, sidechain-ducks under the English narration (`-14 LUFS`), and muxes `muxaro-product-film-4k-en.mp4` + `muxaro-film-en-web.mp4`.
5. `python capture_real_muxaro.py`, `capture_copilot_and_security.py`, `recapture_video_trim.py` — Captures real live interactions and 4K (`3840x2160`) browser plates from `https://muxaro.vercel.app/`.
6. `python render_story_plates.py` & `python render_poster.py` — Renders minimal archival/obsidian story plates and poster.
7. `python compose_film.py` — Assembles the 4K Master and 1080p web MP4.
