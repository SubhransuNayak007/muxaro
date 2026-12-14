import os
import subprocess

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
PLATES = os.path.join(SCRATCH, "story_plates")
AUDIO_DIR = os.path.join(SCRATCH, "audio")
SEG_DIR = os.path.join(SCRATCH, "segments_4k")

REPO = r"d:\yt doenlord"
OUT_MASTER_DIR = os.path.join(REPO, "assets", "animations")
OUT_WEB_DIR = os.path.join(REPO, "apps", "web", "public", "film")

def run_ffmpeg(args):
    res = subprocess.run(["ffmpeg", "-y", *args], capture_output=True, text=True)
    if res.returncode != 0:
        print("FFmpeg ERROR:", res.stderr[-1500:])
        raise RuntimeError(f"FFmpeg failed with {res.returncode}")

def probe_dur(p):
    return float(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", p
    ], text=True).strip())

def build_xfade_group(name, items):
    """
    items: list of (mp4_path, fade_out_to_next)
    Applies settb=1/30000 and fps=30 on each input so xfade never hits timebase mismatch.
    """
    out = os.path.join(SEG_DIR, f"{name}.mp4")
    inputs = []
    durs = []
    for p, _ in items:
        inputs.extend(["-i", p])
        durs.append(probe_dur(p))

    parts = [f"[{i}:v]fps=30,settb=1/30000,format=yuv420p[s{i}]" for i in range(len(items))]
    cur = "[s0]"
    cur_dur = durs[0]

    for i in range(1, len(items)):
        fade = items[i - 1][1]
        nxt = f"[s{i}]"
        out_lbl = f"[v{i}]" if i < len(items) - 1 else "[vout]"
        if fade > 0:
            offset = round(cur_dur - fade, 3)
            parts.append(f"{cur}{nxt}xfade=transition=fade:duration={fade:.3f}:offset={offset:.3f}{out_lbl}")
            cur_dur = offset + durs[i]
        else:
            parts.append(f"{cur}{nxt}concat=n=2:v=1:a=0,settb=1/30000{out_lbl}")
            cur_dur = cur_dur + durs[i]
        cur = out_lbl

    fc = ";".join(parts)
    run_ffmpeg([
        *inputs, "-filter_complex", fc, "-map", "[vout]",
        "-c:v", "libx264", "-crf", "12", "-preset", "fast", "-pix_fmt", "yuv420p", out
    ])
    real_d = probe_dur(out)
    print(f"Group {name}: {real_d:.3f}s")
    return out, real_d

def main():
    # Rebuild s07b_end with +0.60s extra hold (6.55s) so total film is exact 66.00s
    s07b = os.path.join(SEG_DIR, "s07b_end.mp4")
    run_ffmpeg([
        "-i", os.path.join(PLATES, "story_07.webm"),
        "-vf", "trim=start=0.1:duration=3.4,setpts=PTS-STARTPTS,fps=30,scale=3840:2160:flags=lanczos,tpad=stop_mode=clone:stop_duration=4,trim=duration=6.550,setpts=PTS-STARTPTS,format=yuv420p,setsar=1",
        "-frames:v", str(int(round(6.55 * 30))),
        "-an", "-c:v", "libx264", "-crf", "12", "-preset", "fast", s07b
    ])

    # Group 1: Scenes 01 - 03 (0.00 -> 27.50)
    g1, d1 = build_xfade_group("group1_open_video", [
        (os.path.join(SEG_DIR, "s01a_open.mp4"), 0.40),
        (os.path.join(SEG_DIR, "s01b_hero.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s02a_home.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s02b_box.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s03a_vcomp.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s03b_vtrim.mp4"), 0.00),
    ])

    # Group 2: Scene 04 Beat Montage + Scene 05 Copilot (27.50 -> 46.25)
    g2, d2 = build_xfade_group("group2_studios_copilot", [
        (os.path.join(SEG_DIR, "s04a_pdf.mp4"), 0.00),
        (os.path.join(SEG_DIR, "s04b_audio.mp4"), 0.00),
        (os.path.join(SEG_DIR, "s04c_img.mp4"), 0.00),
        (os.path.join(SEG_DIR, "s04d_json.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s05a_copilot.mp4"), 0.25),
        (os.path.join(SEG_DIR, "s05b_copdone.mp4"), 0.00),
    ])

    # Group 3: Scene 06 Privacy + Scene 07 Finale (46.25 -> 66.00)
    g3, d3 = build_xfade_group("group3_privacy_finale", [
        (os.path.join(SEG_DIR, "s06a_priv.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s06b_arch.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s06c_sec.mp4"), 0.30),
        (os.path.join(SEG_DIR, "s07a_home2.mp4"), 0.45),
        (os.path.join(SEG_DIR, "s07b_end.mp4"), 0.00),
    ])

    # Stitch Groups 1 -> 2 -> 3 with 0.30s crossfades + mux Master Audio
    mix_wav = os.path.join(AUDIO_DIR, "muxaro-mix-master.wav")
    master_4k = os.path.join(OUT_MASTER_DIR, "muxaro-product-film-4k-hi.mp4")

    off1 = round(d1 - 0.30, 3)
    off2 = round(off1 + d2 - 0.30, 3)
    fc_final = (
        f"[0:v]fps=30,settb=1/30000,format=yuv420p[g0];"
        f"[1:v]fps=30,settb=1/30000,format=yuv420p[g1];"
        f"[2:v]fps=30,settb=1/30000,format=yuv420p[g2];"
        f"[g0][g1]xfade=transition=fade:duration=0.300:offset={off1:.3f}[m1];"
        f"[m1][g2]xfade=transition=fade:duration=0.300:offset={off2:.3f}[mout];"
        f"[mout]trim=duration=66.000,setpts=PTS-STARTPTS,format=yuv420p[vfinal]"
    )
    print(f"Stitching 4K master (off1={off1}s, off2={off2}s, total~{off2+d3:.2f}s)...")
    run_ffmpeg([
        "-i", g1, "-i", g2, "-i", g3, "-i", mix_wav,
        "-filter_complex", fc_final,
        "-map", "[vfinal]", "-map", "3:a",
        "-c:v", "libx264", "-profile:v", "high", "-level:v", "5.1",
        "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-shortest", master_4k
    ])
    print("4K Master saved:", master_4k, os.path.getsize(master_4k), "bytes, dur:", probe_dur(master_4k))

    web_1080 = os.path.join(OUT_WEB_DIR, "muxaro-film-web.mp4")
    print("Transcoding Web 1080p MP4...")
    run_ffmpeg([
        "-i", master_4k,
        "-vf", "scale=1920:1080:flags=lanczos",
        "-c:v", "libx264", "-profile:v", "high", "-level:v", "4.1",
        "-crf", "22", "-preset", "slow", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", web_1080
    ])
    print("Web 1080p MP4 saved:", web_1080, os.path.getsize(web_1080), "bytes, dur:", probe_dur(web_1080))

if __name__ == "__main__":
    main()
