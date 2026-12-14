import json
import os
import subprocess
import wave
import numpy as np
from scipy.signal import butter, filtfilt

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
VO_DIR = os.path.join(SCRATCH, "vo")
AUDIO_DIR = os.path.join(SCRATCH, "audio")
os.makedirs(AUDIO_DIR, exist_ok=True)

SR = 48000
TOTAL_DUR = 66.00
N_SAMPLES = int(TOTAL_DUR * SR)

# Exact timeline (96 BPM: 1 beat = 0.625s, 1 bar = 2.500s)
TIMELINE = [
    {
        "id": "scene_01",
        "scene_start": 0.00,
        "scene_end": 7.50,
        "vo_offset": 0.55,
        "cues": [
            (0.00, 2.75, "रोज़मर्रा के छोटे-छोटे कामों के लिए,", "For everyday digital tasks,"),
            (2.75, 5.65, "हमें कितने अलग-अलग टूल्स खोलने पड़ते हैं?", "how many separate tools do we end up opening?"),
        ],
    },
    {
        "id": "scene_02",
        "scene_start": 7.50,
        "scene_end": 17.50,
        "vo_offset": 7.95,
        "cues": [
            (0.00, 4.10, "वीडियो, ऑडियो, PDF, इमेज या डेटा —", "Video, audio, PDF, images, or data —"),
            (4.10, 8.35, "अब हर काम के लिए एक ही सलीकेदार वर्कस्पेस। MUXARO.", "now one thoughtfully organized workspace. MUXARO."),
        ],
    },
    {
        "id": "scene_03",
        "scene_start": 17.50,
        "scene_end": 27.50,
        "vo_offset": 18.00,
        "cues": [
            (0.00, 4.30, "वीडियो ट्रिम करें, फॉर्मेट बदलें, साइज़ कम करें या ऑडियो अलग करें —", "Trim video, convert formats, compress size, or extract audio —"),
            (4.30, 8.50, "बिना किसी झंझट के, सीधे अपने कंट्रोल में।", "effortlessly, right in your control."),
        ],
    },
    {
        "id": "scene_04",
        "scene_start": 27.50,
        "scene_end": 37.50,
        "vo_offset": 28.00,
        "cues": [
            (0.00, 3.60, "डॉक्यूमेंट्स से ऑडियो, और इमेज से डेवलपर यूटिलिटीज़ तक —", "From documents to audio, and images to developer utilities —"),
            (3.60, 7.05, "हर ज़रूरी स्टूडियो एक ही जगह जुड़ा है।", "every essential studio connected in one place."),
        ],
    },
    {
        "id": "scene_05",
        "scene_start": 37.50,
        "scene_end": 46.25,
        "vo_offset": 38.00,
        "cues": [
            (0.00, 3.45, "और जटिल वर्कफ़्लोज़ के लिए है MUXARO Copilot —", "And for complex workflows, there is MUXARO Copilot —"),
            (3.45, 7.10, "जो कई स्टेप्स वाले काम को भी आसान बना देता है।", "making multi-step tasks effortless."),
        ],
    },
    {
        "id": "scene_06",
        "scene_start": 46.25,
        "scene_end": 56.25,
        "vo_offset": 46.70,
        "cues": [
            (0.00, 4.55, "ज़्यादातर टूल्स सीधे आपके ब्राउज़र में WebAssembly पर चलते हैं —", "Most tools run directly in your browser via WebAssembly —"),
            (4.55, 8.95, "जहाँ स्पीड के साथ, आपकी प्राइवेसी भी सुरक्षित रहती है।", "prioritizing both speed and your privacy."),
        ],
    },
    {
        "id": "scene_07",
        "scene_start": 56.25,
        "scene_end": 66.00,
        "vo_offset": 56.70,
        "cues": [
            (0.00, 3.80, "कम उलझन। ज़्यादा क्रिएटिविटी।", "Less friction. More creativity."),
            (3.80, 8.10, "आपका पूरा काम, एक ही जगह। MUXARO.", "All your work, in one place. MUXARO."),
        ],
    },
]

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

def felt_piano_note(freq, dur, vel=0.5, pan=0.0):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # Soft hammer attack (12ms) + exponential harmonic decay
    attack = np.minimum(1.0, t / 0.012)
    decay = np.exp(-t * (1.4 + freq / 900.0))
    env = attack * decay * vel
    # Warm fundamental + gentle 2nd/3rd harmonics (felt-damped piano)
    wave_mono = (
        0.76 * np.sin(2 * np.pi * freq * t)
        + 0.19 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 3.5)
        + 0.05 * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 6.0)
    ) * env
    l_gain = np.sqrt(0.5 * (1.0 - pan))
    r_gain = np.sqrt(0.5 * (1.0 + pan))
    return np.stack([wave_mono * l_gain, wave_mono * r_gain], axis=1)

def warm_pad_chord(freqs, dur, attack=1.2, release=1.5, amp=0.14):
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    env = np.ones(n, dtype=np.float32)
    att_n = min(n // 2, int(attack * SR))
    rel_n = min(n // 2, int(release * SR))
    if att_n > 0:
        env[:att_n] = np.sin(0.5 * np.pi * np.linspace(0, 1, att_n))
    if rel_n > 0:
        env[-rel_n:] = np.cos(0.5 * np.pi * np.linspace(0, 1, rel_n))
    stereo = np.zeros((n, 2), dtype=np.float32)
    for idx, f in enumerate(freqs):
        detune = 0.0022 * ((idx % 3) - 1)
        ph_l = 2 * np.pi * (f * (1.0 + detune)) * t
        ph_r = 2 * np.pi * (f * (1.0 - detune)) * t
        # Soft triangle-like warm synth tone
        l = np.sin(ph_l) + 0.14 * np.sin(2 * ph_l)
        r = np.sin(ph_r) + 0.14 * np.sin(2 * ph_r)
        stereo[:, 0] += l
        stereo[:, 1] += r
    stereo *= (amp / max(1, len(freqs))) * env[:, None]
    return stereo

def add_at(buf, start_sec, clip):
    idx = int(start_sec * SR)
    if idx < 0 or idx >= len(buf):
        return
    end = min(len(buf), idx + len(clip))
    buf[idx:end] += clip[:end - idx]

def build_ambient_score():
    music = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    beat = 0.625  # 96 BPM
    bar = 2.500   # 4 beats per bar

    # D major / B minor palette (Hz)
    # Bm9: B2(123.47), F#3(185.00), A3(220.00), C#4(277.18), D4(293.66)
    # Gmaj7: G2(98.00), D3(146.83), F#3(185.00), B3(246.94), D4(293.66)
    # Dmaj9: D3(146.83), A3(220.00), C#4(277.18), E4(329.63), F#4(369.99)
    # Aadd9: A2(110.00), E3(164.81), B3(246.94), C#4(277.18), E4(329.63)
    chords = [
        ("Bm9",   [123.47, 185.00, 220.00, 277.18, 293.66], [293.66, 369.99, 440.00, 554.37]),
        ("Gmaj7", [98.00,  146.83, 185.00, 246.94, 293.66], [246.94, 293.66, 369.99, 493.88]),
        ("Dmaj9", [146.83, 220.00, 277.18, 329.63, 369.99], [293.66, 329.63, 440.00, 587.33]),
        ("Aadd9", [110.00, 164.81, 246.94, 277.18, 329.63], [277.18, 329.63, 440.00, 493.88]),
    ]

    # 26 bars across 65.0s + 1.0s tail
    for b_idx in range(26):
        t_bar = b_idx * bar
        name, pad_freqs, arp_freqs = chords[b_idx % 4]

        # Pad intensity arc (restraint -> build -> intimate privacy -> warm resolve)
        if t_bar < 7.5:
            pad_amp = 0.08
        elif t_bar < 27.5:
            pad_amp = 0.13
        elif t_bar < 46.25:
            pad_amp = 0.16
        elif t_bar < 56.25:
            pad_amp = 0.10
        else:
            pad_amp = 0.15 if t_bar < 62.5 else 0.09

        add_at(music, t_bar, warm_pad_chord(pad_freqs, bar + 0.6, attack=0.7, release=0.9, amp=pad_amp))

        # Subtle root felt-piano note on downbeat of each bar
        add_at(music, t_bar, felt_piano_note(pad_freqs[0] * 2.0, 2.4, vel=0.16, pan=-0.12))

        # Gentle 8th/quarter piano motion after Scene 01 opening (7.5s..62.5s)
        if 7.5 <= t_bar < 62.5:
            if t_bar < 46.25 or t_bar >= 56.25:
                # Beats 1.5, 2.5, 3.5 gentle arpeggio
                add_at(music, t_bar + 1 * beat, felt_piano_note(arp_freqs[0], 1.6, vel=0.10, pan=0.18))
                add_at(music, t_bar + 2 * beat, felt_piano_note(arp_freqs[1], 1.6, vel=0.11, pan=-0.20))
                add_at(music, t_bar + 3 * beat, felt_piano_note(arp_freqs[2], 1.8, vel=0.10, pan=0.22))
            if 17.5 <= t_bar < 46.25:
                # Subtle soft electronic pulse on beats 1 and 3 (low sine thump)
                for p_t in [t_bar, t_bar + 2 * beat]:
                    n_p = int(0.18 * SR)
                    tp = np.arange(n_p, dtype=np.float32) / SR
                    f_sweep = 68.0 - 24.0 * (tp / 0.18)
                    thump = np.sin(2 * np.pi * f_sweep * tp) * np.exp(-tp * 18.0) * 0.09
                    add_at(music, p_t, np.stack([thump, thump], axis=1))

    # Final resolved Dmaj9 bell-like piano chime at 62.5s
    add_at(music, 62.50, felt_piano_note(587.33, 3.2, vel=0.14, pan=0.0))
    add_at(music, 62.50, felt_piano_note(440.00, 3.2, vel=0.12, pan=-0.15))
    add_at(music, 62.50, felt_piano_note(369.99, 3.2, vel=0.12, pan=0.15))

    # Subtle UI tactile sounds aligned to scene interactions (subtle, clean, never cheesy)
    def ui_tap(amp=0.06, freq=1200.0):
        n_u = int(0.035 * SR)
        tu = np.arange(n_u, dtype=np.float32) / SR
        sig = np.sin(2 * np.pi * freq * tu) * np.exp(-tu * 140.0) * amp
        return np.stack([sig, sig], axis=1)

    def ui_confirm(amp=0.07):
        n_u = int(0.26 * SR)
        tu = np.arange(n_u, dtype=np.float32) / SR
        s1 = np.sin(2 * np.pi * 587.33 * tu) * np.exp(-tu * 18.0)
        s2 = np.sin(2 * np.pi * 880.00 * np.maximum(0, tu - 0.065)) * np.exp(-np.maximum(0, tu - 0.065) * 16.0) * (tu >= 0.065)
        sig = (s1 + s2) * amp
        return np.stack([sig * 0.9, sig * 1.0], axis=1)

    # Subtle taps on clicks & soft confirmations on completed local runs
    for tap_t in [10.8, 13.4, 19.8, 22.1, 30.2, 32.8, 35.3, 40.4, 42.6]:
        add_at(music, tap_t, ui_tap(amp=0.045, freq=980.0))
    for ok_t in [26.2, 29.5, 44.6]:
        add_at(music, ok_t, ui_confirm(amp=0.055))

    # Smooth overall fade-in & fade-out
    fi = int(1.0 * SR)
    fo = int(2.2 * SR)
    music[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
    music[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[:, None]
    music = lowpass(music, 6800.0)
    return music

def fmt_ts_vtt(sec: float) -> str:
    ms = int(round(sec * 1000))
    h = ms // 3600000
    ms %= 3600000
    m = ms // 60000
    ms %= 60000
    s = ms // 1000
    ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"

def fmt_ts_srt(sec: float) -> str:
    return fmt_ts_vtt(sec).replace(".", ",")

def main():
    vo_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    hi_cues = []
    en_cues = []

    for item in TIMELINE:
        wav_path = os.path.join(VO_DIR, f"{item['id']}.wav")
        arr, sr = load_wav_stereo(wav_path)
        mono = arr.mean(axis=1)
        nz = np.where(np.abs(mono) > 0.008)[0]
        i0 = max(0, int(nz[0]) - int(0.04 * sr)) if len(nz) else 0
        i1 = min(len(arr), int(nz[-1]) + int(0.08 * sr)) if len(nz) else len(arr)
        trimmed = arr[i0:i1].copy()

        # Soft 18ms fades
        f_n = min(len(trimmed) // 4, int(0.018 * sr))
        if f_n > 0:
            trimmed[:f_n] *= np.linspace(0, 1, f_n, dtype=np.float32)[:, None]
            trimmed[-f_n:] *= np.linspace(1, 0, f_n, dtype=np.float32)[:, None]

        add_at(vo_bus, item["vo_offset"], trimmed)
        real_dur = len(trimmed) / sr
        print(f"Placed {item['id']} at {item['vo_offset']:.2f}s -> {item['vo_offset'] + real_dur:.2f}s (dur {real_dur:.2f}s)")

        # Scale cue windows cleanly to real_dur
        last_cue_end = item["cues"][-1][1]
        scale = real_dur / last_cue_end if last_cue_end > 0 else 1.0
        for s_rel, e_rel, hi_txt, en_txt in item["cues"]:
            t_start = item["vo_offset"] + s_rel * scale
            t_end = item["vo_offset"] + e_rel * scale
            hi_cues.append((t_start, t_end, hi_txt))
            en_cues.append((t_start, t_end, en_txt))

    # Save standalone Voiceover Master
    vo_master_wav = os.path.join(AUDIO_DIR, "muxaro-vo-hi-master.wav")
    save_wav_stereo(vo_master_wav, vo_bus)

    # Build Ambient Electronic + Piano Score
    music_bus = build_ambient_score()
    music_wav = os.path.join(AUDIO_DIR, "muxaro-score.wav")
    save_wav_stereo(music_wav, music_bus)

    # Smooth sidechain envelope: duck music by ~6.5 dB when VO is speaking
    vo_env = np.abs(vo_bus).max(axis=1)
    # 120ms smoothing window
    win = int(0.18 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    vo_smooth = np.convolve(vo_env, kernel, mode="same")
    duck = 1.0 - 0.56 * np.clip(vo_smooth / 0.04, 0.0, 1.0)
    mix = vo_bus * 0.96 + music_bus * (duck[:, None] * 0.68)

    raw_mix_wav = os.path.join(AUDIO_DIR, "muxaro-mix-raw.wav")
    final_mix_wav = os.path.join(AUDIO_DIR, "muxaro-mix-master.wav")
    save_wav_stereo(raw_mix_wav, mix)

    # Final broadcast stereo loudnorm (-14 LUFS, -1.0 dBTP)
    subprocess.run([
        "ffmpeg", "-y", "-i", raw_mix_wav,
        "-af", "loudnorm=I=-14:TP=-1.0:LRA=8",
        "-ar", "48000", "-ac", "2", final_mix_wav
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # Write VTT and SRT files (Hindi + English)
    for lang, cues in [("hi", hi_cues), ("en", en_cues)]:
        vtt_lines = ["WEBVTT", ""]
        srt_lines = []
        for idx, (s, e, txt) in enumerate(cues, 1):
            vtt_lines.append(f"{fmt_ts_vtt(s)} --> {fmt_ts_vtt(e)}")
            vtt_lines.append(txt)
            vtt_lines.append("")
            srt_lines.append(str(idx))
            srt_lines.append(f"{fmt_ts_srt(s)} --> {fmt_ts_srt(e)}")
            srt_lines.append(txt)
            srt_lines.append("")
        with open(os.path.join(AUDIO_DIR, f"muxaro-film.{lang}.vtt"), "w", encoding="utf-8") as f:
            f.write("\n".join(vtt_lines))
        with open(os.path.join(AUDIO_DIR, f"muxaro-film.{lang}.srt"), "w", encoding="utf-8") as f:
            f.write("\n".join(srt_lines))

    print("Master audio & subtitles generated cleanly!")

if __name__ == "__main__":
    main()
