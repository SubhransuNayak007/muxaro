import os
import subprocess

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
CAPTURES = os.path.join(SCRATCH, "captures")
PLATES = os.path.join(SCRATCH, "story_plates")
AUDIO_DIR = os.path.join(SCRATCH, "audio")
SEG_DIR = os.path.join(SCRATCH, "segments_4k")
os.makedirs(SEG_DIR, exist_ok=True)

REPO = r"d:\yt doenlord"
OUT_MASTER_DIR = os.path.join(REPO, "assets", "animations")
OUT_WEB_DIR = os.path.join(REPO, "apps", "web", "public", "film")
os.makedirs(OUT_MASTER_DIR, exist_ok=True)
os.makedirs(OUT_WEB_DIR, exist_ok=True)

FPS = 30

def run_ffmpeg(args):
    subprocess.run(["ffmpeg", "-y", *args], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def make_plate_shot(name, png_path, dur, z_start=1.00, z_end=1.05, focus_x=0.5, focus_y=0.5):
    frames = int(round(dur * FPS))
    out = os.path.join(SEG_DIR, f"{name}.mp4")
    # Sub-pixel jitter-free zoompan via 2x supersample (7680x4320)
    z_expr = f"{z_start}+({z_end}-{z_start})*(on/{max(1, frames-1)})"
    x_expr = f"(iw-iw/zoom)*{focus_x}"
    y_expr = f"(ih-ih/zoom)*{focus_y}"
    vf = (
        f"scale=7680:4320:flags=lanczos,"
        f"zoompan=z='{z_expr}':x='{x_expr}':y='{y_expr}':d={frames}:s=3840x2160:fps={FPS},"
        f"format=yuv420p,setsar=1"
    )
    run_ffmpeg(["-loop", "1", "-i", png_path, "-vf", vf, "-t", f"{dur:.3f}", "-c:v", "libx264", "-crf", "12", "-preset", "fast", out])
    print(f"Built plate shot {name}: {dur:.2f}s ({frames} frames)")
    return out

def make_video_shot(name, src_path, src_start, src_dur, out_dur, speed=1.0):
    out = os.path.join(SEG_DIR, f"{name}.mp4")
    frames = int(round(out_dur * FPS))
    # Speed up/down cleanly and pad/trim exact frame count
    pts_factor = 1.0 / speed
    vf = (
        f"trim=start={src_start:.3f}:duration={src_dur:.3f},"
        f"setpts=(PTS-STARTPTS)*{pts_factor:.5f},"
        f"fps={FPS},"
        f"scale=3840:2160:flags=lanczos,"
        f"tpad=stop_mode=clone:stop_duration=2,"
        f"trim=duration={out_dur:.3f},"
        f"setpts=PTS-STARTPTS,"
        f"format=yuv420p,setsar=1"
    )
    run_ffmpeg(["-i", src_path, "-vf", vf, "-frames:v", str(frames), "-an", "-c:v", "libx264", "-crf", "12", "-preset", "fast", out])
    print(f"Built video shot {name}: {out_dur:.2f}s ({frames} frames)")
    return out

def main():
    # Total raw segment sum with 7 xfade overlaps of 0.30s (= 2.10s) -> 68.10s - 2.10s = 66.00s exact!
    # Wait: let's track exact cumulative durations!
    # Let's define each shot + transition into next shot: (shot_path, out_dur, fade_to_next)
    shots = []

    # Scene 01 (0.00 - 7.50)
    shots.append((make_video_shot("s01a_open", os.path.join(PLATES, "story_01.webm"), 0.1, 5.4, 5.40, speed=1.0), 5.40, 0.40))
    shots.append((make_plate_shot("s01b_hero", os.path.join(CAPTURES, "plate_home_hero.png"), 2.80, 1.00, 1.045, 0.5, 0.42), 2.80, 0.30))

    # Scene 02 (7.50 - 17.50)
    shots.append((make_video_shot("s02a_home", os.path.join(CAPTURES, "home.webm"), 0.4, 10.8, 6.75, speed=1.6), 6.75, 0.30))
    shots.append((make_plate_shot("s02b_box", os.path.join(CAPTURES, "plate_home_studio_box.png"), 3.85, 1.02, 1.07, 0.5, 0.55), 3.85, 0.30))

    # Scene 03 (17.50 - 27.50)
    shots.append((make_plate_shot("s03a_vcomp", os.path.join(CAPTURES, "plate_video_compressor.png"), 3.25, 1.00, 1.05, 0.52, 0.50), 3.25, 0.30))
    shots.append((make_video_shot("s03b_vtrim", os.path.join(CAPTURES, "video_trim.webm"), 2.0, 13.0, 7.35, speed=1.77), 7.35, 0.30))

    # Scene 04 (27.50 - 37.50) — 4 crisp 2.50s rhythmic match-cuts on the 96 BPM bar grid (0.00s overlap!)
    shots.append((make_video_shot("s04a_pdf", os.path.join(CAPTURES, "pdf_compress.webm"), 5.5, 5.5, 2.50, speed=2.2), 2.50, 0.00))
    shots.append((make_plate_shot("s04b_audio", os.path.join(CAPTURES, "plate_audio_daw.png"), 2.50, 1.02, 1.08, 0.5, 0.58), 2.50, 0.00))
    shots.append((make_video_shot("s04c_img", os.path.join(CAPTURES, "image_studio.webm"), 2.2, 4.1, 2.50, speed=1.64), 2.50, 0.00))
    shots.append((make_plate_shot("s04d_json", os.path.join(CAPTURES, "plate_json_studio.png"), 2.50, 1.02, 1.07, 0.45, 0.45), 2.50, 0.30))

    # Scene 05 (37.50 - 46.25)
    shots.append((make_video_shot("s05a_copilot", os.path.join(CAPTURES, "copilot.webm"), 0.8, 12.8, 6.40, speed=2.0), 6.40, 0.25))
    shots.append((make_plate_shot("s05b_copdone", os.path.join(CAPTURES, "plate_copilot_done.png"), 2.90, 1.00, 1.045, 0.55, 0.55), 2.90, 0.30))

    # Scene 06 (46.25 - 56.25)
    shots.append((make_plate_shot("s06a_priv", os.path.join(CAPTURES, "plate_home_privacy.png"), 3.20, 1.00, 1.05, 0.5, 0.45), 3.20, 0.30))
    shots.append((make_video_shot("s06b_arch", os.path.join(PLATES, "story_06.webm"), 0.1, 4.1, 4.65, speed=0.88), 4.65, 0.30))
    shots.append((make_plate_shot("s06c_sec", os.path.join(CAPTURES, "plate_docs_security.png"), 2.75, 1.00, 1.04, 0.52, 0.48), 2.75, 0.30))

    # Scene 07 (56.25 - 66.00)
    shots.append((make_plate_shot("s07a_home2", os.path.join(CAPTURES, "plate_home_hero.png"), 4.25, 1.05, 1.00, 0.5, 0.42), 4.25, 0.45))
    shots.append((make_video_shot("s07b_end", os.path.join(PLATES, "story_07.webm"), 0.1, 3.4, 5.95, speed=1.0), 5.95, 0.00))

    # Build FFmpeg xfade / concat chain
    inputs = []
    for p, _, _ in shots:
        inputs.extend(["-i", p])

    filter_parts = []
    cur_label = "[0:v]"
    cur_dur = shots[0][1]

    for idx in range(1, len(shots)):
        prev_fade = shots[idx - 1][2]
        next_dur = shots[idx][1]
        next_label = f"[{idx}:v]"
        out_label = f"[v{idx}]" if idx < len(shots) - 1 else "[vout]"

        if prev_fade > 0.0:
            offset = cur_dur - prev_fade
            filter_parts.append(f"{cur_label}{next_label}xfade=transition=fade:duration={prev_fade:.3f}:offset={offset:.3f}{out_label}")
            cur_dur = offset + next_dur
        else:
            # Instant beat-cut via xfade duration=0.001 or concat? Use clean concat-like xfade or concat filter!
            # Actually xfade with duration=0.033 (1 frame) or concat filter! Let's use concat filter for crisp 0-frame cut.
            filter_parts.append(f"{cur_label}{next_label}concat=n=2:v=1:a=0{out_label}")
            cur_dur = cur_dur + next_dur
        cur_label = out_label

    print(f"Total assembled video duration before final trim: {cur_dur:.3f}s")
    filter_parts.append("[vout]trim=duration=66.000,setpts=PTS-STARTPTS,format=yuv420p[vfinal]")

    mix_wav = os.path.join(AUDIO_DIR, "muxaro-mix-master.wav")
    inputs.extend(["-i", mix_wav])
    audio_idx = len(shots)

    master_4k = os.path.join(OUT_MASTER_DIR, "muxaro-product-film-4k-hi.mp4")
    filter_complex = ";".join(filter_parts)

    print("Rendering 4K Master (3840x2160 @ 30fps)...")
    run_ffmpeg([
        *inputs,
        "-filter_complex", filter_complex,
        "-map", "[vfinal]",
        "-map", f"{audio_idx}:a",
        "-c:v", "libx264", "-profile:v", "high", "-level:v", "5.1",
        "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart",
        "-shortest",
        master_4k
    ])
    print("4K Master saved:", master_4k, os.path.getsize(master_4k), "bytes")

    web_1080 = os.path.join(OUT_WEB_DIR, "muxaro-film-web.mp4")
    print("Transcoding optimized Web 1080p MP4...")
    run_ffmpeg([
        "-i", master_4k,
        "-vf", "scale=1920:1080:flags=lanczos",
        "-c:v", "libx264", "-profile:v", "high", "-level:v", "4.1",
        "-crf", "22", "-preset", "slow", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart",
        web_1080
    ])
    print("Web MP4 saved:", web_1080, os.path.getsize(web_1080), "bytes")

if __name__ == "__main__":
    main()
