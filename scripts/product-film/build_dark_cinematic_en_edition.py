import os
import subprocess
import urllib.request
import wave
import numpy as np
from scipy.signal import butter, filtfilt

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
AUDIO_DIR = os.path.join(SCRATCH, "audio")
OV_DIR = os.path.join(SCRATCH, "openverse")
os.makedirs(OV_DIR, exist_ok=True)

REPO = r"d:\yt doenlord"
OUT_MASTER_DIR = os.path.join(REPO, "assets", "animations")
OUT_WEB_DIR = os.path.join(REPO, "apps", "web", "public", "film")

SR = 48000
TOTAL_DUR = 66.00
N_SAMPLES = int(TOTAL_DUR * SR)

OPENVERSE_TRACKS = {
    "slow_cinematic.mp3": "https://cdn.freesound.org/previews/384/384202_2866779-hq.mp3",
    "parallel_universe.mp3": "https://cdn.freesound.org/previews/404/404458_7038073-hq.mp3",
    "dark_drone.mp3": "https://cdn.freesound.org/previews/614/614485_155898-hq.mp3",
}

def download_and_decode(name, url, dur_sec=66.0):
    mp3 = os.path.join(OV_DIR, name)
    wav = os.path.join(OV_DIR, name.replace(".mp3", ".wav"))
    if not os.path.exists(mp3):
        req = urllib.request.Request(url, headers={"User-Agent": "MuxaroStudio/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r, open(mp3, "wb") as f:
            f.write(r.read())
    subprocess.run([
        "ffmpeg", "-y", "-stream_loop", "-1", "-i", mp3,
        "-t", f"{dur_sec:.2f}", "-ar", str(SR), "-ac", "2", wav
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return wav

def load_wav_stereo(path):
    with wave.open(path, "rb") as w:
        sr = w.getframerate()
        nch = w.getnchannels()
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    arr = raw.reshape(-1, nch)
    if nch == 1:
        arr = np.repeat(arr, 2, axis=1)
    return arr, sr

def save_wav_stereo(path, arr):
    clipped = np.clip(arr, -0.98, 0.98)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())

def lowpass(sig, cutoff, order=3):
    b, a = butter(order, cutoff / (0.5 * SR), btype="low")
    return filtfilt(b, a, sig, axis=0)

def highpass(sig, cutoff, order=2):
    b, a = butter(order, cutoff / (0.5 * SR), btype="high")
    return filtfilt(b, a, sig, axis=0)

def dark_piano_note(freq, dur, vel=0.5, pan=0.0):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    att = np.minimum(1.0, t / 0.010)
    dec = np.exp(-t * (1.25 + freq / 950.0))
    env = att * dec * vel
    # Deep resonant piano timbre + slight moody 2nd/3rd harmonic warmth
    mono = (
        0.74 * np.sin(2 * np.pi * freq * t)
        + 0.21 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 2.8)
        + 0.05 * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 5.5)
    ) * env
    l_g = np.sqrt(0.5 * (1.0 - pan))
    r_g = np.sqrt(0.5 * (1.0 + pan))
    return np.stack([mono * l_g, mono * r_g], axis=1)

def add_at(buf, start_sec, clip):
    idx = int(start_sec * SR)
    if idx < 0 or idx >= len(buf):
        return
    end = min(len(buf), idx + len(clip))
    buf[idx:end] += clip[:end - idx]

def build_dark_cinematic_score():
    # 1. Fetch & normalize CC0 Openverse cinematic beds
    ov_beds = {}
    for name, url in OPENVERSE_TRACKS.items():
        try:
            w = download_and_decode(name, url, TOTAL_DUR)
            arr, _ = load_wav_stereo(w)
            if len(arr) < N_SAMPLES:
                pad = np.zeros((N_SAMPLES, 2), dtype=np.float32)
                pad[:len(arr)] = arr
                arr = pad
            else:
                arr = arr[:N_SAMPLES]
            rms = float(np.sqrt(np.mean(arr ** 2))) + 1e-9
            ov_beds[name] = arr * (0.08 / rms)
            print(f"Loaded CC0 Openverse BGM: {name} (rms normalized)")
        except Exception as e:
            print(f"Skipping {name}: {e}")

    # 2. Build 89 BPM B-minor "Dark / Me and the Devil" atmospheric piano & sub-bass pulse
    beat = 60.0 / 89.0  # 0.67416s
    bar = beat * 4.0    # 2.6966s
    synth = np.zeros((N_SAMPLES, 2), dtype=np.float32)

    # B minor progression inspired by Dark's moody tension: Bm -> G -> Em9 -> F#7sus4/Dmaj9
    # Roots: B1(61.74), G1(49.00), E2(82.41), F#1(46.25) / D2(73.42)
    prog = [
        (61.74, [123.47, 185.00, 246.94, 293.66], [369.99, 440.00, 493.88]),  # Bm9
        (49.00, [98.00,  146.83, 196.00, 246.94], [293.66, 369.99, 493.88]),  # Gmaj7
        (82.41, [82.41,  164.81, 246.94, 293.66], [329.63, 369.99, 440.00]),  # Em9
        (73.42, [110.00, 164.81, 220.00, 277.18], [329.63, 369.99, 554.37]),  # F#m/A -> Dmaj9 lift
    ]

    n_bars = int(TOTAL_DUR / bar) + 1
    for b_idx in range(n_bars):
        t_bar = b_idx * bar
        if t_bar >= TOTAL_DUR - 1.0:
            break
        sub_f, chord_f, top_f = prog[b_idx % 4]

        # Moody deep octave piano strike on beat 1 (signature Dark tension feel)
        vel_bass = 0.24 if t_bar < 7.5 else (0.30 if t_bar < 46.0 else 0.22)
        add_at(synth, t_bar, dark_piano_note(sub_f * 2.0, 2.5, vel=vel_bass, pan=-0.08))
        add_at(synth, t_bar + 0.015, dark_piano_note(sub_f, 2.5, vel=vel_bass * 0.75, pan=0.06))

        # Sparse brooding piano voicing on beats 2 & 4
        if t_bar >= 4.0:
            add_at(synth, t_bar + beat, dark_piano_note(chord_f[1], 1.8, vel=0.11, pan=-0.22))
            add_at(synth, t_bar + 2 * beat, dark_piano_note(chord_f[2], 1.8, vel=0.13, pan=0.18))
            add_at(synth, t_bar + 3 * beat, dark_piano_note(top_f[0], 1.5, vel=0.10, pan=-0.14))

        # Subtle slow Dark-style heartbeat sub-thump & muted analog tick (7.5s .. 58s)
        if 7.5 <= t_bar < 58.0:
            for p_off in [0.0, 2 * beat]:
                pt = t_bar + p_off
                n_p = int(0.22 * SR)
                tp = np.arange(n_p, dtype=np.float32) / SR
                f_sw = 62.0 - 24.0 * (tp / 0.22)
                thump = np.sin(2 * np.pi * f_sw * tp) * np.exp(-tp * 15.0) * 0.14
                add_at(synth, pt, np.stack([thump, thump], axis=1))
            # Crisp muted analog tick on offbeats (beats 2 and 4)
            for t_off in [beat, 3 * beat]:
                tt = t_bar + t_off
                n_t = int(0.03 * SR)
                tu = np.arange(n_t, dtype=np.float32) / SR
                rng = np.random.default_rng(int(tt * 100))
                tick = (np.sin(2 * np.pi * 1650 * tu) * 0.5 + rng.standard_normal(n_t).astype(np.float32) * 0.5) * np.exp(-tu * 110.0) * 0.035
                add_at(synth, tt, np.stack([tick * 0.85, tick * 1.15], axis=1))

    # Final Dmaj9 warm resolve chord at 61.5s
    for idx_f, rf in enumerate([146.83, 220.00, 293.66, 369.99, 587.33]):
        add_at(synth, 61.50 + idx_f * 0.04, dark_piano_note(rf, 4.0, vel=0.14, pan=(idx_f - 2) * 0.12))

    # Blend CC0 Openverse cinematic beds gently across narrative arc
    bed = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    t_ax = np.arange(N_SAMPLES, dtype=np.float32) / SR

    if "dark_drone.mp3" in ov_beds:
        # Subtle brooding drone in Opening + Privacy sections
        w_drone = np.where(t_ax < 12.0, 0.35, np.where((t_ax >= 45.0) & (t_ax < 57.0), 0.38, 0.14)).astype(np.float32)
        bed += lowpass(ov_beds["dark_drone.mp3"], 1800.0) * w_drone[:, None]

    if "parallel_universe.mp3" in ov_beds:
        # Main cinematic ambient sweep across Studios & Copilot (15s .. 64s)
        w_par = np.clip((t_ax - 10.0) / 6.0, 0.0, 1.0).astype(np.float32) * 0.52
        bed += lowpass(highpass(ov_beds["parallel_universe.mp3"], 90.0), 4200.0) * w_par[:, None]

    if "slow_cinematic.mp3" in ov_beds:
        # Warm emotional strings/piano texture lifting the middle & finale
        w_slow = np.clip((t_ax - 22.0) / 8.0, 0.0, 1.0).astype(np.float32) * 0.42
        bed += lowpass(highpass(ov_beds["slow_cinematic.mp3"], 110.0), 4500.0) * w_slow[:, None]

    # Combine Dark-inspired 89 BPM piano/sub-pulse + CC0 Openverse cinematic textures
    combined = synth * 0.85 + bed * 0.72
    fi = int(1.0 * SR)
    fo = int(2.4 * SR)
    combined[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
    combined[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[:, None]
    combined = lowpass(combined, 5800.0)
    return combined

def main():
    score = build_dark_cinematic_score()
    score_wav = os.path.join(AUDIO_DIR, "muxaro-score-en-cinematic.wav")
    save_wav_stereo(score_wav, score)

    # Mix cleanly with English SaaS VO (with smooth sidechain ducking)
    vo_en, _ = load_wav_stereo(os.path.join(AUDIO_DIR, "muxaro-vo-en-master.wav"))
    if len(vo_en) < N_SAMPLES:
        pad = np.zeros((N_SAMPLES, 2), dtype=np.float32)
        pad[:len(vo_en)] = vo_en
        vo_en = pad
    else:
        vo_en = vo_en[:N_SAMPLES]

    vo_env = np.abs(vo_en).max(axis=1)
    win = int(0.18 * SR)
    vo_smooth = np.convolve(vo_env, np.ones(win, dtype=np.float32) / win, mode="same")
    duck = 1.0 - 0.58 * np.clip(vo_smooth / 0.038, 0.0, 1.0)
    mix = vo_en * 0.98 + score * (duck[:, None] * 0.65)

    raw_mix = os.path.join(AUDIO_DIR, "muxaro-mix-en-cinematic-raw.wav")
    final_mix = os.path.join(AUDIO_DIR, "muxaro-mix-en-cinematic-master.wav")
    save_wav_stereo(raw_mix, mix)
    subprocess.run([
        "ffmpeg", "-y", "-i", raw_mix,
        "-af", "loudnorm=I=-14:TP=-1.0:LRA=8",
        "-ar", str(SR), "-ac", "2", final_mix
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # Remux 4K English Master & Web 1080p English MP4 (-c:v copy for zero video re-encoding!)
    master_hi_4k = os.path.join(OUT_MASTER_DIR, "muxaro-product-film-4k-hi.mp4")
    master_en_4k = os.path.join(OUT_MASTER_DIR, "muxaro-product-film-4k-en.mp4")
    web_hi_1080 = os.path.join(OUT_WEB_DIR, "muxaro-film-web.mp4")
    web_en_1080 = os.path.join(OUT_WEB_DIR, "muxaro-film-en-web.mp4")

    subprocess.run([
        "ffmpeg", "-y", "-i", master_hi_4k, "-i", final_mix,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-shortest", master_en_4k
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    subprocess.run([
        "ffmpeg", "-y", "-i", web_hi_1080, "-i", final_mix,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-shortest", web_en_1080
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    print("4K English Master:", master_en_4k, os.path.getsize(master_en_4k), "bytes")
    print("Web 1080p English:", web_en_1080, os.path.getsize(web_en_1080), "bytes")

if __name__ == "__main__":
    main()
