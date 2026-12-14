# Muxaro — Berhampur launch film

## Creative direction

A 34-second launch film rooted in **Berhampur, Odisha**. It opens on the actual Muxaro interface and the place/time cue, then moves through changing compositions of real product screens and capture footage. Type is part of the composition; every panel shows a real Muxaro screen. The score is the existing warm piano-led project bed. No synthetic narration, generated visuals, stock montage, preset transition pack, or generic SaaS end card.

The pacing takes cues from the supplied launch references: quick shifts in scale and composition, brief product details between readable holds, and music-led cuts. The result stays specific to Muxaro through its real interfaces and Berhampur credit.

## Picture rhythm

| Approx. time | Picture | Sound |
|---|---|---|
| 0–3s | Berhampur time/place set over a dark, asymmetrical collage of the real home and trimmer screens. | Score starts with a soft piano breath. |
| 3–6.5s | Real video trimmer capture, full frame. | Cut on a musical beat; retain natural UI audio only if clean. |
| 6.5–10.3s | Audio, document, and image screens arranged at different scales. | Warm score, no stock whooshes. |
| 10.3–17.1s | Audio and Copilot real screen recordings, with a privacy story capture. | Music carries the transitions. |
| 17.1–29s | Quick, clean product card changes: PDF, compressor, and a three-surface workflow composition. | A small lift in the score; no novelty chimes. |
| 29–34s | Real Muxaro homepage returns, then the wordmark and “636 tools. One workspace.” sit with it. | Score resolves naturally. |

## Human voice recording

The available narration files were generated speech, so they are not used. Record a real person speaking conversationally, close to the mic, with natural pauses and no announcer delivery. Aim for a warm, clear, local founder voice. Keep the music under the speech. The script is written for about 26–29 seconds at an unhurried pace; leave the final few seconds for the product reveal.

> How many tabs does one simple task take? A video here. A PDF there. Audio, images, little jobs that send us somewhere new. Muxaro brings the everyday tools into one workspace. Trim a clip. Shape the audio. Get a document ready. And when a job takes a few steps, Copilot can help carry it through. Muxaro. One workspace for the work we do online.

Record as one 34-second mono or stereo WAV at 48 kHz, with the spoken lines landing naturally against the cut and a short pause before the last line. Avoid reading the on-screen copy verbatim. When supplied, the recorded voice can be mixed with the score using `--voice path/to/recorded-voice.wav`.

## Anti-template review

- Every card uses a real Muxaro screen capture; the layouts change in scale and hierarchy rather than repeating a stock grid.
- The location cue is Berhampur, Odisha, not a generic city montage.
- The music carries the edit; there are no canned transition sounds.
- The voice is reserved for a real recording. Synthesized speech is not presented as human.
- The final product screen remains visible with the wordmark; the logo does not float alone on a generic end plate.

## Source assets

- Product captures and screen plates: `C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch\captures`
- Story capture: the same scratch folder's `story_plates`
- Existing score: `assets/animations/muxaro-score.wav`
- Build script: `scripts/berhampur-launch/build_berhampur_launch.py`

The picture edit can be rendered without speech as a music-only review cut. The human-voice master is complete once a real recording is added.
