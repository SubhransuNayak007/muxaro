"""Build a Berhampur launch-film picture edit from real Muxaro captures."""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SCRATCH_DEFAULT = Path(r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch")
FPS, WIDTH, HEIGHT = 30, 1920, 1080
TOTAL = 34.0
INK, PAPER, BLUE = "#111723", "#F4F1EA", "#3D6FE8"
FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
FFPROBE = shutil.which("ffprobe") or "ffprobe"


def run(args: list[str]) -> None:
    subprocess.run(args, check=True)


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    path = Path(r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf")
    if not path.exists():
        path = Path(r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf")
    return ImageFont.truetype(str(path), size)


def card(canvas: Image.Image, path: Path, box: tuple[int, int, int, int], crop: bool = False) -> None:
    x, y, w, h = box
    src = Image.open(path).convert("RGB")
    ratio = max(w / src.width, h / src.height) if crop else min(w / src.width, h / src.height)
    size = (round(src.width * ratio), round(src.height * ratio))
    src = src.resize(size, Image.Resampling.LANCZOS)
    if crop:
        left, top = (src.width - w) // 2, (src.height - h) // 2
        src = src.crop((left, top, left + w, top + h))
    else:
        plate = Image.new("RGB", (w, h), "#FFFFFF")
        plate.paste(src, ((w - src.width) // 2, (h - src.height) // 2))
        src = plate
    shadow = Image.new("RGBA", (w + 56, h + 56))
    ImageDraw.Draw(shadow).rounded_rectangle((20, 20, w + 30, h + 30), radius=4, fill=(10, 15, 25, 72))
    shadow = shadow.filter(ImageFilter.GaussianBlur(14))
    canvas.paste(shadow, (x - 20, y - 12), shadow)
    canvas.paste(src, (x, y))
    ImageDraw.Draw(canvas).rectangle((x, y, x + w - 1, y + h - 1), outline="#D9D5CC", width=2)


def compose(path: Path, assets: dict[str, Path], layout: str) -> None:
    # Build graphic boards at design resolution; the export stage scales them cleanly.
    bg = Image.new("RGB", (1920, 1080), PAPER)
    d = ImageDraw.Draw(bg)
    if layout == "opening":
        d.rectangle((0, 0, 1919, 1079), fill=INK)
        d.text((108, 86), "BERHAMPUR, ODISHA  /  08:47", font=font(24), fill="#C4C9D0")
        d.text((108, 142), "One place for the work", font=font(68, True), fill="#F8F7F3")
        d.text((108, 222), "that fills your browser.", font=font(68, True), fill="#F8F7F3")
        card(bg, assets["home"], (740, 345, 1030, 580))
        card(bg, assets["trim"], (118, 500, 720, 340))
        d.line((108, 954, 1812, 954), fill=BLUE, width=3)
    elif layout == "formats":
        d.text((108, 76), "A file changes. Your workspace doesn’t.", font=font(54, True), fill=INK)
        card(bg, assets["audio"], (108, 255, 960, 540))
        card(bg, assets["pdf"], (1124, 278, 650, 365))
        card(bg, assets["image"], (1230, 630, 540, 303))
        d.text((110, 922), "AUDIO", font=font(22, True), fill="#555C65")
        d.text((1130, 687), "DOCUMENTS", font=font(20, True), fill="#555C65")
    elif layout == "workflows":
        d.rectangle((0, 0, 1919, 1079), fill="#E8E5DD")
        d.text((108, 84), "From one small task", font=font(56, True), fill=INK)
        d.text((108, 150), "to the whole workflow.", font=font(56, True), fill=INK)
        card(bg, assets["copilot"], (106, 300, 1150, 648))
        card(bg, assets["privacy"], (1260, 260, 560, 315))
        card(bg, assets["studio"], (1330, 640, 500, 281))
    elif layout == "ending":
        d.rectangle((0, 0, 1919, 1079), fill=INK)
        card(bg, assets["hero"], (110, 112, 1700, 700))
        d.text((112, 852), "MUXARO", font=font(58, True), fill="#F8F7F3")
        d.text((430, 878), "636 tools. One workspace.", font=font(30), fill="#CFD3DA")
        d.text((112, 966), "BERHAMPUR, ODISHA", font=font(24), fill="#9FA8B5")
    bg.save(path, quality=95)


def still_clip(out: Path, image: Path, duration: float, size: tuple[int, int]) -> None:
    w, h = size
    frames = round(duration * FPS)
    vf = f"scale={w*2}:{h*2}:force_original_aspect_ratio=increase:flags=lanczos,zoompan=z='1.025+0.018*on/{max(frames-1,1)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={w}x{h}:fps={FPS},setsar=1,format=yuv420p"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-i", str(image), "-vf", vf, "-frames:v", str(frames), "-an", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", str(out)])


def video_clip(out: Path, src: Path, start: float, duration: float, size: tuple[int, int]) -> None:
    w, h = size
    vf = f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},fps={FPS},setsar=1,format=yuv420p"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", str(start), "-i", str(src), "-t", str(duration), "-vf", vf, "-an", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", str(out)])


def main() -> None:
    global WIDTH, HEIGHT
    parser = argparse.ArgumentParser()
    parser.add_argument("--scratch", type=Path, default=Path(os.environ.get("MUXARO_FILM_SCRATCH", SCRATCH_DEFAULT)))
    parser.add_argument("--size", choices=("1080p", "4k"), default="1080p")
    parser.add_argument("--voice", type=Path, help="Optional human-recorded, full-length 48 kHz WAV, with timed pauses.")
    args = parser.parse_args()
    WIDTH, HEIGHT = (1920, 1080) if args.size == "1080p" else (3840, 2160)
    size = (WIDTH, HEIGHT)
    cap, plates = args.scratch / "captures", args.scratch / "story_plates"
    a = {"home": cap / "plate_home_studio_box.png", "trim": cap / "plate_video_trim_done.png", "audio": cap / "plate_audio_daw.png", "pdf": cap / "plate_pdf_hub.png", "image": cap / "image_studio.webm", "copilot": cap / "plate_copilot_done.png", "privacy": cap / "plate_home_privacy.png", "studio": cap / "plate_json_studio.png", "hero": cap / "plate_home_hero.png"}
    required = [*a.values(), cap / "video_trim.webm", cap / "audio_daw.webm", cap / "copilot.webm", cap / "home.webm", plates / "story_06.webm", ROOT / "assets/animations/muxaro-score.wav"]
    missing = [str(p) for p in required if not p.exists()]
    if missing:
        raise FileNotFoundError("Missing launch assets:\n" + "\n".join(missing))

    work = ROOT / "assets/animations/.berhampur-launch-work"
    work.mkdir(parents=True, exist_ok=True)
    # Convert the one short image-studio capture to a representative still for the collage.
    image_still = work / "image_studio.png"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.2", "-i", str(a["image"]), "-frames:v", "1", str(image_still)])
    a["image"] = image_still
    durations = [3.0, 3.5, 3.8, 3.0, 3.8, 3.5, 4.2, 4.2, 5.0]
    clips: list[Path] = []
    boards = [(0, "opening"), (2, "formats"), (5, "workflows"), (8, "ending")]
    board_paths: dict[int, Path] = {}
    for idx, name in boards:
        p = work / f"board_{name}.jpg"
        compose(p, a, name)
        board_paths[idx] = p
    sources = [
        ("board", board_paths[0], 0),
        ("video", cap / "video_trim.webm", 1.6),
        ("board", board_paths[2], 0),
        ("video", cap / "audio_daw.webm", 1.0),
        ("video", cap / "copilot.webm", 1.0),
        ("video", plates / "story_06.webm", 0.1),
        ("still", cap / "plate_pdf_hub.png", 0),
        ("still", cap / "plate_video_compressor.png", 0),
        ("board", board_paths[8], 0),
    ]
    for i, ((kind, src, start), duration) in enumerate(zip(sources, durations), 1):
        out = work / f"shot_{i:02d}.mp4"
        if kind == "video":
            video_clip(out, src, start, duration, size)
        else:
            still_clip(out, src, duration, size)
        clips.append(out)
    concat_file = work / "concat.txt"
    concat_file.write_text("\n".join(f"file '{p.as_posix()}'" for p in clips), encoding="utf-8")
    picture = work / "picture.mp4"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(concat_file), "-c", "copy", str(picture)])

    out = ROOT / "assets/animations" / f"muxaro-berhampur-launch-{args.size}-en.mp4"
    score = ROOT / "assets/animations/muxaro-score.wav"
    audio = "[1:a]atrim=duration=34,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.1,afade=t=out:st=31.8:d=2.2,volume=-4dB[bed]"
    inputs = ["-i", str(picture), "-i", str(score)]
    if args.voice:
        if not args.voice.exists():
            raise FileNotFoundError(args.voice)
        inputs += ["-i", str(args.voice)]
        audio += ";[2:a]atrim=duration=34,asetpts=PTS-STARTPTS,highpass=f=80,acompressor=threshold=0.12:ratio=2.2:attack=8:release=120,volume=1.0[voice];[bed][voice]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:LRA=8:TP=-1.2[mix]"
        amap = "[mix]"
    else:
        audio += ";[bed]loudnorm=I=-18:LRA=9:TP=-1.2[mix]"
        amap = "[mix]"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", *inputs, "-filter_complex", audio, "-map", "0:v:0", "-map", amap, "-t", f"{TOTAL:.3f}", "-c:v", "libx264", "-profile:v", "high", "-crf", "18", "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", str(out)])
    web = ROOT / "apps/web/public/film/muxaro-berhampur-launch-web.mp4"
    web.parent.mkdir(parents=True, exist_ok=True)
    if args.size == "1080p":
        shutil.copy2(out, web)
    poster = ROOT / "assets/animations/muxaro-berhampur-launch-poster.jpg"
    sheet = ROOT / "assets/animations/muxaro-berhampur-launch-sheet.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "30.0", "-i", str(out), "-frames:v", "1", "-q:v", "2", str(poster)])
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(out), "-vf", "fps=1/2,scale=320:-1,tile=5x4:padding=8:margin=8", "-frames:v", "1", "-q:v", "3", str(sheet)])
    run([FFPROBE, "-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate,codec_name", "-of", "default=noprint_wrappers=1", str(out)])
    print(f"Wrote {out}")
    if args.size == "1080p":
        print(f"Wrote {web}")


if __name__ == "__main__":
    main()
