# Muxaro Launch-Film Repository Research

This is the working knowledge map for the supplied video, animation, Blender, and post-production repositories. The repos were reviewed as references and design systems; the film below does not copy their example films, brand assets, or source code.

## Direction principles adopted

- **Story before effects.** The film follows one artefact through a real Muxaro workflow. Every scene changes the state of that artefact or reveals why the next action matters.
- **Real product, changing compositions.** Real Muxaro screens move between full-frame footage, layered editorial arrangements, and fast product detail cuts.
- **Real product evidence.** Product UI comes from the existing capture plates and recordings in the YT/download scratch assets. No invented customer logos, fake metrics, or generic dashboard mockups.
- **Premium motion language.** Muxaro gets a restrained, decisive, premium motion personality: one signature ease, three duration classes, no bounce, no glitch, no screen shake, no gratuitous wipes.
- **Proof, not taste claims.** The build emits a frame sheet, poster frame, and join inspection frames. A final film is not accepted from a first/last-frame glance.
- **Sound is human.** Use the existing warm score as a gentle bed. Narration comes only from a real person recorded for this film; the available synthesized files are excluded.

## Repository map and how each one informs this project

| Repository | Useful knowledge acquired | Use in Muxaro film |
|---|---|---|
| [reanimate](https://github.com/NiazMorshed2007/reanimate) | Capture a reference at a fixed viewport/FPS, inspect animation declarations, write a property-level motion spec, then compare reference and clone frame by frame. | The film build keeps a beat list and exports poster, sheet, and join frames; real UI captures are treated as evidence rather than approximated mockups. |
| [Remotion skills](https://github.com/remotion-dev/skills) | Remotion projects should separate composition, timing, media, captions, and render concerns; render and review at the target FPS. | The build is deterministic and timeline-driven even though this pass uses FFmpeg rather than adding a new Remotion runtime to the existing repo. |
| [motion-design-skill](https://github.com/LottieFiles/motion-design-skill) | Choose emotional intent, motion personality, primary property, duration, easing, hero staging, secondary motion, and ambient motion before implementation. | Premium personality, decelerated entrances, accelerated exits, and restrained secondary motion are explicit in the brief. |
| [motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing) | The “AI slop” tells are measurable: default easing, flat grounds, held end cards, corner labels, counters, and unrelated card layouts. | The compositions use real Muxaro screens at changing scale and hierarchy; every card is tied to a product workflow. |
| [cinetic](https://github.com/Leonxlnx/cinetic) | A launch film needs a story, concept, devices, beats, world, poster frame, join test, motion passes, polish passes, licensed sound, and credits. | `BERHAMPUR_LAUNCH_FILM_BRIEF.md` follows this production order; the build script emits review artifacts. |
| [MG Styles 15](https://github.com/Vincentwei1021/mg-styles-15) | Code-drawn films become repeatable when every frame is a function of time; style is selected intentionally rather than mixed scene by scene. | The film uses a single Muxaro world and a single signal motif; the style palette is not a grab bag. |
| [Huashu Art Motion](https://github.com/alchaincyf/huashu-art-motion) | Art can be animated as a controlled grammar with parameterized clips, coherent texture families, and a narrative role for each visual style. | Berhampur is a restrained time/place cue, not stock wallpaper; the product stays the hero. |
| [Blender skills](https://github.com/EL4CTEO/blender-skills) | Blender work should be saved, measurable, reviewed under production lighting, and validated through camera framing, compositing, animation, and video-editing checks. | Blender is kept as an optional second-stage hero-object route. Blender is not installed in this environment, so the first pass does not pretend to have a Blender render. |
| [FFmpeg](https://github.com/FFmpeg/FFmpeg) | Use ffmpeg/ffprobe for exact frame-rate, trim, scale, mux, loudness, and verification work. | The delivered build uses ffprobe metadata, exact 30fps cuts, high-quality scaling, AAC audio, and fast-start web output. |
| [Manim](https://github.com/ManimCommunity/manim) | Programmatic animation is valuable when geometry or explanation is the subject. | Not selected for this product film; Muxaro’s real UI and a single motion motif communicate more truthfully. |
| [Anidoodle](https://github.com/alexgreensh/anidoodle) | Deterministic drawing and scored films benefit from the same source producing the same image at every render. | The film script is deterministic; no generative image or random particle system is used. |
| [react-postprocessing](https://github.com/pmndrs/react-postprocessing) | Post effects should be combined deliberately and profiled; bloom, noise, vignette, and depth effects are not free. | This pass avoids a fake “cinematic” stack; the designed ground and footage carry the look. |
| [three.quarks](https://github.com/Alchemist0823/three.quarks) | Particle systems are useful for purposeful VFX and should be batched and capped. | No particle layer is used in the first launch pass; a future Blender/Three hero can add a small, measured signal-dust effect. |
| [librosa](https://github.com/librosa/librosa) | Beat, onset, tempo, and spectral analysis can place edits on musical events rather than arbitrary time. | The final pass should use the supplied score’s downbeats and the script’s join timestamps as the timing contract. |
| [WhisperX](https://github.com/m-bain/whisperX) | Word-level timestamps, alignment, VAD, and diarization are the right tools when narration or subtitles are added. | Align the final human recording and manually review product names before any subtitle pass. |
| [Openverse](https://openverse.org/) | External music/SFX must be checked for license and credited; the repo’s own film pipeline already contains Openverse-derived material. | This pass reuses the existing project score and does not add uncredited stock imagery. |
| [EffectCraft](https://github.com/storytold/effectcraft) | A compositing tool can be useful for a later artist-led finishing pass, but the project is alpha and should not become a hidden dependency. | Not introduced into the build; FFmpeg remains the deterministic export path. |
| [Tweakpane](https://github.com/cocopon/tweakpane) | Parameter panes are useful when tuning motion, camera, effects, or render variants. | Not added to the runtime; the build script exposes explicit CLI parameters instead of a hidden interactive control surface. |

## Skill-to-deliverable translation

1. `BRIEF` defines the product, audience, promise, world, and restrictions.
2. `BEATS` defines story, concept, devices, joins, sound, and poster frame.
3. `build_berhampur_launch.py` renders deterministic scene clips from existing assets.
4. FFmpeg/ffprobe validate duration, frame rate, dimensions, stream presence, and loudness-ready audio.
5. Review artifacts make the work inspectable before a release export.

## What is deliberately not used

- No AI-generated people, city wallpaper, fake testimonials, or invented performance numbers.
- No synthesized voice presented as human, template intro, logo-only end card, or unrelated feature carousel.
- No Blender claim until Blender is available and a saved `.blend` plus render evidence exists.
- No external dependency is installed into the web app just to make a video; the existing asset and capture pipeline stays intact.

