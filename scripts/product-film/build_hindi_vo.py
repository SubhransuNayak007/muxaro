import asyncio
import json
import os
import subprocess
import urllib.request
from datetime import datetime as dt, timezone as tz
import edge_tts
from edge_tts.drm import DRM

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
VO_DIR = os.path.join(SCRATCH, "vo")
os.makedirs(VO_DIR, exist_ok=True)

VOICE = "hi-IN-MadhurNeural"
PITCH = "-10Hz"
RATE = "-3%"

SCENES = [
    {
        "id": "scene_01",
        "start_target": 0.8,
        "hi": "रोज़मर्रा के छोटे-छोटे कामों के लिए, हमें कितने अलग-अलग टूल्स खोलने पड़ते हैं?",
        "en": "For everyday digital tasks, how many separate tools do we end up opening?",
    },
    {
        "id": "scene_02",
        "start_target": 8.0,
        "hi": "वीडियो, ऑडियो, पीडीएफ, इमेज या डेटा — अब हर काम के लिए एक ही सलीकेदार वर्कस्पेस। मक्सारो।",
        "en": "Video, audio, PDF, images, or data — now one thoughtfully organized workspace. MUXARO.",
    },
    {
        "id": "scene_03",
        "start_target": 16.5,
        "hi": "वीडियो ट्रिम करें, फॉर्मेट बदलें, साइज़ कम करें या ऑडियो अलग करें — बिना किसी झंझट के, सीधे अपने कंट्रोल में।",
        "en": "Trim video, convert formats, compress size, or extract audio — effortlessly, in your control.",
    },
    {
        "id": "scene_04",
        "start_target": 28.5,
        "hi": "डॉक्यूमेंट्स से ऑडियो, और इमेज से डेवलपर यूटिलिटीज़ तक — हर ज़रूरी स्टूडियो एक ही जगह जुड़ा है।",
        "en": "From documents to audio, and images to developer utilities — every essential studio connected in one place.",
    },
    {
        "id": "scene_05",
        "start_target": 40.5,
        "hi": "और जटिल वर्कफ़्लोज़ के लिए है मक्सारो कोपायलट — जो कई स्टेप्स वाले काम को भी आसान बना देता है।",
        "en": "And for complex workflows, there is MUXARO Copilot — making multi-step tasks effortless.",
    },
    {
        "id": "scene_06",
        "start_target": 49.5,
        "hi": "ज़्यादातर काम सीधे आपके ब्राउज़र में वेबअसेंबली पर चलते हैं — जहाँ स्पीड के साथ, आपकी प्राइवेसी भी सुरक्षित रहती है।",
        "en": "Most tools run directly in your browser via WebAssembly — prioritizing both speed and your privacy.",
    },
    {
        "id": "scene_07",
        "start_target": 59.5,
        "hi": "कम उलझन। ज़्यादा क्रिएटिविटी। आपका पूरा काम, एक ही जगह। मक्सारो।",
        "en": "Less friction. More creativity. All your work, in one place. MUXARO.",
    },
]

# Display subtitles keep proper brand spellings (PDF, MUXARO, Copilot, WebAssembly)
DISPLAY_HI = {
    "scene_01": "रोज़मर्रा के छोटे-छोटे कामों के लिए, हमें कितने अलग-अलग टूल्स खोलने पड़ते हैं?",
    "scene_02": "वीडियो, ऑडियो, PDF, इमेज या डेटा — अब हर काम के लिए एक ही सलीकेदार वर्कस्पेस। MUXARO.",
    "scene_03": "वीडियो ट्रिम करें, फॉर्मेट बदलें, साइज़ कम करें या ऑडियो अलग करें — सीधे अपने कंट्रोल में।",
    "scene_04": "डॉक्यूमेंट्स से ऑडियो, और इमेज से डेवलपर यूटिलिटीज़ तक — हर ज़रूरी स्टूडियो एक जगह जुड़ा है।",
    "scene_05": "और जटिल वर्कफ़्लोज़ के लिए है MUXARO Copilot — जो मल्टी-स्टेप काम को भी आसान बनाता है।",
    "scene_06": "ज़्यादातर टूल्स सीधे आपके ब्राउज़र में WebAssembly पर चलते हैं — स्पीड और प्राइवेसी के साथ।",
    "scene_07": "कम उलझन। ज़्यादा क्रिएटिविटी। आपका पूरा काम, एक ही जगह। MUXARO.",
}

def probe_duration(path: str) -> float:
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ], text=True).strip()
    return float(out)

async def synth_all():
    # Sync Edge-TTS DRM clock skew using server Date header
    try:
        req = urllib.request.Request("https://www.bing.com", method="HEAD")
        with urllib.request.urlopen(req, timeout=5) as resp:
            srv_date = resp.headers.get("Date")
            if srv_date:
                srv_ts = DRM.parse_rfc2616_date(srv_date)
                if srv_ts:
                    skew = srv_ts - DRM.get_unix_timestamp()
                    DRM.adj_clock_skew_seconds(skew)
                    print(f"Adjusted clock skew by {skew:.1f}s using server Date: {srv_date}")
    except Exception as e:
        print("Clock skew check note:", e)

    manifest = []
    for sc in SCENES:
        raw_mp3 = os.path.join(VO_DIR, f"{sc['id']}_raw.mp3")
        master_wav = os.path.join(VO_DIR, f"{sc['id']}.wav")
        vtt_path = os.path.join(VO_DIR, f"{sc['id']}.vtt")

        comm = edge_tts.Communicate(sc["hi"], VOICE, pitch=PITCH, rate=RATE)
        submaker = edge_tts.SubMaker()
        with open(raw_mp3, "wb") as f:
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    f.write(chunk["data"])
                elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
                    submaker.feed(chunk)
        with open(vtt_path, "w", encoding="utf-8") as sf:
            sf.write(submaker.get_srt())

        # Crisp, deep broadcast voice mastering filter chain
        af = (
            "highpass=f=65,"
            "equalizer=f=115:t=q:w=1.2:g=3.2,"
            "equalizer=f=280:t=q:w=1.5:g=-1.8,"
            "equalizer=f=3400:t=q:w=1.4:g=2.8,"
            "equalizer=f=9000:t=q:w=1.2:g=1.5,"
            "acompressor=threshold=-18dB:ratio=2.8:attack=12:release=140:makeup=2,"
            "loudnorm=I=-15:TP=-1.5:LRA=7"
        )
        subprocess.run([
            "ffmpeg", "-y", "-i", raw_mp3,
            "-af", af, "-ar", "48000", "-ac", "2", master_wav
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        dur = probe_duration(master_wav)
        manifest.append({
            "id": sc["id"],
            "start_target": sc["start_target"],
            "duration": round(dur, 3),
            "hi_display": DISPLAY_HI[sc["id"]],
            "en_display": sc["en"],
            "wav": master_wav,
        })
        print(f"{sc['id']}: {dur:.2f}s (starts ~{sc['start_target']}s, ends ~{sc['start_target']+dur:.2f}s)")

    with open(os.path.join(VO_DIR, "vo_manifest.json"), "w", encoding="utf-8") as mf:
        json.dump(manifest, mf, ensure_ascii=False, indent=2)

if __name__ == "__main__":
    asyncio.run(synth_all())
