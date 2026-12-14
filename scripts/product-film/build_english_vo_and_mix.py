import asyncio
import json
import os
import subprocess
import urllib.request
import wave
import numpy as np
import edge_tts
from edge_tts.drm import DRM

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
VO_EN_DIR = os.path.join(SCRATCH, "vo_en")
AUDIO_DIR = os.path.join(SCRATCH, "audio")
os.makedirs(VO_EN_DIR, exist_ok=True)
os.makedirs(AUDIO_DIR, exist_ok=True)

REPO = r"d:\yt doenlord"
OUT_MASTER_DIR = os.path.join(REPO, "assets", "animations")
OUT_WEB_DIR = os.path.join(REPO, "apps", "web", "public", "film")

VOICE = "en-US-AndrewMultilingualNeural"
PITCH = "-4Hz"
RATE = "+4%"
SR = 48000
TOTAL_DUR = 66.00
N_SAMPLES = int(TOTAL_DUR * SR)

SCENES = [
    {
        "id": "scene_01",
        "vo_offset": 0.60,
        "text": "Think about your morning. How many separate tabs do you open just to get one simple file done?",
        "cues": [
            (0.00, 0.32, "Think about your morning.", "अपनी सुबह के बारे में सोचिए।"),
            (0.32, 1.00, "How many separate tabs do you open just to get one simple file done?", "सिर्फ़ एक फ़ाइल के लिए हम कितने अलग-अलग टैब खोलते हैं?"),
        ],
    },
    {
        "id": "scene_02",
        "vo_offset": 7.80,
        "text": "Video, audio, PDFs, images, and developer data — unified inside one calm, local-first workspace. This is Muxaro.",
        "cues": [
            (0.00, 0.45, "Video, audio, PDFs, images, and developer data —", "वीडियो, ऑडियो, PDF, इमेज और डेवलपर डेटा —"),
            (0.45, 1.00, "unified inside one calm, local-first workspace. This is MUXARO.", "एक शांत, लोकल-फ़र्स्ट वर्कस्पेस में जुड़े हैं। यह है MUXARO."),
        ],
    },
    {
        "id": "scene_03",
        "vo_offset": 17.85,
        "text": "Trim clips losslessly, convert formats, hit exact file sizes, or extract studio audio — right in your browser, with zero friction.",
        "cues": [
            (0.00, 0.56, "Trim clips losslessly, convert formats, hit exact file sizes, or extract studio audio —", "बिना क्वालिटी खोए क्लिप ट्रिम करें, फॉर्मेट बदलें या ऑडियो अलग करें —"),
            (0.56, 1.00, "right in your browser, with zero friction.", "सीधे आपके ब्राउज़र में, बिना किसी झंझट के।"),
        ],
    },
    {
        "id": "scene_04",
        "vo_offset": 27.80,
        "text": "From compressing PDFs and editing waveforms, to optimizing images and inspecting JSON — every studio shares one memory.",
        "cues": [
            (0.00, 0.56, "From compressing PDFs and editing waveforms, to optimizing images and inspecting JSON —", "PDF कम्प्रेशन और वेवफ़ॉर्म एडिटिंग से लेकर इमेज और JSON तक —"),
            (0.56, 1.00, "every studio shares one memory.", "हर स्टूडियो एक ही मेमोरी से जुड़ा है।"),
        ],
    },
    {
        "id": "scene_05",
        "vo_offset": 37.80,
        "text": "And for multi-step work, Muxaro Copilot plans the flow, runs local tools, and delivers clean results in seconds.",
        "cues": [
            (0.00, 0.44, "And for multi-step work,", "और जब काम कई स्टेप्स का हो,"),
            (0.44, 1.00, "MUXARO Copilot plans the flow, runs local tools, and delivers clean results in seconds.", "MUXARO Copilot वर्कफ़्लो प्लान कर सेकंड्स में रिज़ल्ट देता है।"),
        ],
    },
    {
        "id": "scene_06",
        "vo_offset": 46.60,
        "text": "Powered by WebAssembly and WebGPU, most work never leaves your device — with cloud workers or APIs strictly when you choose.",
        "cues": [
            (0.00, 0.50, "Powered by WebAssembly and WebGPU, most work never leaves your device —", "WebAssembly और WebGPU के साथ ज़्यादातर काम आपके डिवाइस पर ही रहता है —"),
            (0.50, 1.00, "with cloud workers or APIs strictly when you choose.", "और क्लाउड या API तभी चलते हैं जब आप चुनें।"),
        ],
    },
    {
        "id": "scene_07",
        "vo_offset": 56.75,
        "text": "Less clutter. More craft. All six hundred thirty-six tools, in one place. Muxaro.",
        "cues": [
            (0.00, 0.36, "Less clutter. More craft.", "कम उलझन। ज़्यादा क्रिएटिविटी।"),
            (0.36, 1.00, "All 636 tools, in one place. MUXARO.", "सभी 636 टूल्स, एक ही जगह। MUXARO."),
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

async def main():
    try:
        req = urllib.request.Request("https://www.bing.com", method="HEAD")
        with urllib.request.urlopen(req, timeout=5) as resp:
            srv_date = resp.headers.get("Date")
            if srv_date:
                srv_ts = DRM.parse_rfc2616_date(srv_date)
                if srv_ts:
                    DRM.adj_clock_skew_seconds(srv_ts - DRM.get_unix_timestamp())
    except Exception:
        pass

    vo_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    en_cues = []
    hi_cues = []

    af = (
        "highpass=f=65,"
        "equalizer=f=115:t=q:w=1.2:g=2.8,"
        "equalizer=f=280:t=q:w=1.5:g=-1.5,"
        "equalizer=f=3500:t=q:w=1.4:g=2.5,"
        "equalizer=f=9000:t=q:w=1.2:g=1.2,"
        "acompressor=threshold=-18dB:ratio=2.6:attack=12:release=140:makeup=2,"
        "loudnorm=I=-15:TP=-1.5:LRA=7"
    )

    for sc in SCENES:
        raw_mp3 = os.path.join(VO_EN_DIR, f"{sc['id']}_raw.mp3")
        master_wav = os.path.join(VO_EN_DIR, f"{sc['id']}.wav")
        comm = edge_tts.Communicate(sc["text"], VOICE, pitch=PITCH, rate=RATE)
        with open(raw_mp3, "wb") as f:
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    f.write(chunk["data"])
        subprocess.run(["ffmpeg", "-y", "-i", raw_mp3, "-af", af, "-ar", str(SR), "-ac", "2", master_wav],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        arr, sr = load_wav_stereo(master_wav)
        mono = arr.mean(axis=1)
        nz = np.where(np.abs(mono) > 0.008)[0]
        i0 = max(0, int(nz[0]) - int(0.04 * sr)) if len(nz) else 0
        i1 = min(len(arr), int(nz[-1]) + int(0.08 * sr)) if len(nz) else len(arr)
        trimmed = arr[i0:i1].copy()
        f_n = min(len(trimmed) // 4, int(0.018 * sr))
        if f_n > 0:
            trimmed[:f_n] *= np.linspace(0, 1, f_n, dtype=np.float32)[:, None]
            trimmed[-f_n:] *= np.linspace(1, 0, f_n, dtype=np.float32)[:, None]

        idx = int(sc["vo_offset"] * SR)
        end = min(N_SAMPLES, idx + len(trimmed))
        vo_bus[idx:end] += trimmed[:end - idx]
        real_dur = (end - idx) / SR
        print(f"{sc['id']}: offset={sc['vo_offset']:.2f}s -> {sc['vo_offset'] + real_dur:.2f}s (dur {real_dur:.2f}s)")

        for p0, p1, en_txt, hi_txt in sc["cues"]:
            t0 = sc["vo_offset"] + p0 * real_dur
            t1 = sc["vo_offset"] + p1 * real_dur
            en_cues.append((t0, t1, en_txt))
            hi_cues.append((t0, t1, hi_txt))

    vo_master = os.path.join(AUDIO_DIR, "muxaro-vo-en-master.wav")
    save_wav_stereo(vo_master, vo_bus)

    music_bus, _ = load_wav_stereo(os.path.join(AUDIO_DIR, "muxaro-score.wav"))
    if len(music_bus) < N_SAMPLES:
        pad = np.zeros((N_SAMPLES, 2), dtype=np.float32)
        pad[:len(music_bus)] = music_bus
        music_bus = pad
    else:
        music_bus = music_bus[:N_SAMPLES]

    vo_env = np.abs(vo_bus).max(axis=1)
    win = int(0.18 * SR)
    vo_smooth = np.convolve(vo_env, np.ones(win, dtype=np.float32) / win, mode="same")
    duck = 1.0 - 0.56 * np.clip(vo_smooth / 0.04, 0.0, 1.0)
    mix = vo_bus * 0.96 + music_bus * (duck[:, None] * 0.68)

    raw_mix = os.path.join(AUDIO_DIR, "muxaro-mix-en-raw.wav")
    final_mix = os.path.join(AUDIO_DIR, "muxaro-mix-en-master.wav")
    save_wav_stereo(raw_mix, mix)
    subprocess.run([
        "ffmpeg", "-y", "-i", raw_mix, "-af", "loudnorm=I=-14:TP=-1.0:LRA=8",
        "-ar", str(SR), "-ac", "2", final_mix
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # Save English voiceover master + synced VTT/SRT files
    save_wav_stereo(os.path.join(OUT_MASTER_DIR, "muxaro-vo-en-master.wav"), vo_bus)
    for lang, cues in [("en", en_cues), ("hi", hi_cues)]:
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
        with open(os.path.join(OUT_WEB_DIR, f"muxaro-film-en-edition.{lang}.vtt"), "w", encoding="utf-8") as f:
            f.write("\n".join(vtt_lines))
        with open(os.path.join(OUT_MASTER_DIR, f"muxaro-film-en-edition.{lang}.vtt"), "w", encoding="utf-8") as f:
            f.write("\n".join(vtt_lines))
        with open(os.path.join(OUT_MASTER_DIR, f"muxaro-film-en-edition.{lang}.srt"), "w", encoding="utf-8") as f:
            f.write("\n".join(srt_lines))

    print("English SaaS VO master, mix, and captions built cleanly!")

if __name__ == "__main__":
    asyncio.run(main())
