"""Build the Muxaro Bengaluru launch film from captured product assets.

The composition is intentionally small and inspectable: a single signal line carries
the viewer through real Muxaro captures. No stock footage, generated imagery, or
template transition pack is required.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SCRATCH = Path(
    r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
)
FPS = 30
TOTAL = 35.0


def ffmpeg_bin(name: str) -> str:
    value = shutil.which(name)
    if not value:
        raise RuntimeError(f"{name} is required to build the launch film")
    return value


FFMPEG = ffmpeg_bin("ffmpeg")
FFPROBE = ffmpeg_bin("ffprobe")


def run(args: list[str]) -> None:
    print("+", " ".join(args[:4]), "…")
    subprocess.run(args, check=True)


def esc_filter(value: str) -> str:
    return value.replace("\\", "/").replace(":", r"\:").replace("'", r"\'")


def font_file(bold: bool = False) -> str:
    name = "segoeuib.ttf" if bold else "segoeui.ttf"
    path = Path(rf"C:\Windows\Fonts\{name}")
    if not path.exists():
        path = Path(r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf")
    return esc_filter(str(path))


def require_assets(paths: list[Path]) -> None:
    missing = [str(p) for p in paths if not p.exists()]
    if missing:
        raise FileNotFoundError("Missing launch-film assets:\n" + "\n".join(missing))


def make_dark_plate(out: Path, duration: float, title: str, subline: str = "") -> None:
    title = esc_filter(title)
    subline = esc_filter(subline)
    fnt = font_file(False)
    fnt_bold = font_file(True)
    vf = (
        f"drawbox=x=160:y=540:w=1600:h=4:color=0x4A8CFF@0.95:t=fill,"
        f"drawbox=x=160:y=536:w=84:h=12:color=0x4A8CFF@0.22:t=fill,"
        f"drawtext=fontfile='{fnt}':text='{subline}':fontcolor=0x9AA6B8:fontsize=28:x=160:y=208:",
        f"drawtext=fontfile='{fnt_bold}':text='{title}':fontcolor=0xF1F5FA:fontsize=76:x=160:y=420:"
    )
    # drawtext requires a complete expression; append safe alpha/box options after
    # composing the two drawtext filters.
    vf = (
        f"drawbox=x=160:y=540:w=1600:h=4:color=0x4A8CFF@0.95:t=fill,"
        f"drawbox=x=160:y=536:w=84:h=12:color=0x4A8CFF@0.22:t=fill,"
        f"drawtext=fontfile='{fnt}':text='{subline}':fontcolor=0x9AA6B8:fontsize=28:x=160:y=208,"
        f"drawtext=fontfile='{fnt_bold}':text='{title}':fontcolor=0xF1F5FA:fontsize=76:x=160:y=420"
    )
    run(
        [
            FFMPEG,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"color=c=0x0B0E14:s={WIDTH}x{HEIGHT}:r={FPS}",
            "-vf",
            vf,
            "-t",
            f"{duration:.3f}",
            "-c:v",
            "libx264",
            "-crf",
            "16",
            "-preset",
            "medium",
            "-pix_fmt",
            "yuv420p",
            str(out),
        ]
    )


def make_end_plate(out: Path, duration: float) -> None:
    fnt = font_file(False)
    fnt_bold = font_file(True)
    vf = (
        f"drawbox=x=160:y=540:w=1600:h=4:color=0x4A8CFF@0.95:t=fill,"
        f"drawtext=fontfile='{fnt_bold}':text='MUXARO':fontcolor=0xF1F5FA:fontsize=112:x=(W-text_w)/2:y=405,"
        f"drawtext=fontfile='{fnt}':text='636 tools  ·  one workspace':fontcolor=0x9AA6B8:fontsize=30:x=(W-text_w)/2:y=570"
    )
    run(
        [
            FFMPEG,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"color=c=0x0B0E14:s={WIDTH}x{HEIGHT}:r={FPS}",
            "-vf",
            vf,
            "-t",
            f"{duration:.3f}",
            "-c:v",
            "libx264",
            "-crf",
            "16",
            "-preset",
            "medium",
            "-pix_fmt",
            "yuv420p",
            str(out),
        ]
    )


def make_video_clip(out: Path, source: Path, start: float, duration: float) -> None:
    vf = (
        f"scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=increase:flags=lanczos,"
        f"crop={WIDTH}:{HEIGHT},fps={FPS},setsar=1,format=yuv420p"
    )
    run(
        [
            FFMPEG,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-ss",
            f"{start:.3f}",
            "-i",
            str(source),
            "-t",
            f"{duration:.3f}",
            "-vf",
            vf,
            "-an",
            "-c:v",
            "libx264",
            "-crf",
            "16",
            "-preset",
            "medium",
            "-pix_fmt",
            "yuv420p",
            str(out),
        ]
    )


def make_plate_clip(out: Path, source: Path, duration: float, focus_x: float = 0.5, focus_y: float = 0.5) -> None:
    frames = round(duration * FPS)
    x = f"(iw-iw/zoom)*{focus_x:.3f}"
    y = f"(ih-ih/zoom)*{focus_y:.3f}"
    vf = (
        f"scale={WIDTH*2}:{HEIGHT*2}:force_original_aspect_ratio=increase:flags=lanczos,"
        f"zoompan=z='1.02+0.035*on/{max(1, frames-1)}':x='{x}':y='{y}':d=1:s={WIDTH}x{HEIGHT}:fps={FPS},"
        "setsar=1,format=yuv420p"
    )
    run(
        [
            FFMPEG,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-loop",
            "1",
            "-i",
            str(source),
            "-vf",
            vf,
            "-frames:v",
            str(frames),
            "-c:v",
            "libx264",
            "-crf",
            "16",
            "-preset",
            "medium",
            "-pix_fmt",
            "yuv420p",
            str(out),
        ]
    )


def concat(clips: list[Path], out: Path, work: Path) -> None:
    list_file = work / "concat.txt"
    list_file.write_text("\n".join(f"file '{p.as_posix()}'" for p in clips), encoding="utf-8")
    run(
        [
            FFMPEG,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_file),
            "-c",
            "copy",
            str(out),
        ]
    )


def mux(video: Path, score: Path, out: Path) -> None:
    af = "atrim=duration=35,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=32.5:d=2.5,loudnorm=I=-14:LRA=7:TP=-1.0,volume=-1.2dB"
    run(
        [
            FFMPEG,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(video),
            "-i",
            str(score),
            "-filter:a",
            af,
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-t",
            f"{TOTAL:.3f}",
            "-c:v",
            "libx264",
            "-profile:v",
            "high",
            "-level:v",
            "4.1",
            "-crf",
            "18",
            "-preset",
            "slow",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "256k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-movflags",
            "+faststart",
            str(out),
        ]
    )


def inspect_and_stills(final: Path, out_dir: Path) -> None:
    poster = out_dir / "muxaro-bangalore-launch-poster.jpg"
    sheet = out_dir / "muxaro-bangalore-launch-sheet.jpg"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "31.0", "-i", str(final), "-frames:v", "1", "-q:v", "2", str(poster)])
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", str(final), "-vf", "fps=1/3,scale=320:-1,tile=4x3:padding=8:margin=8", "-frames:v", "1", "-q:v", "3", str(sheet)])
    run([FFPROBE, "-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate,codec_name", "-of", "default=noprint_wrappers=1", str(final)])


def main() -> None:
    global WIDTH, HEIGHT
    parser = argparse.ArgumentParser()
    parser.add_argument("--scratch", type=Path, default=Path(os.environ.get("MUXARO_FILM_SCRATCH", DEFAULT_SCRATCH)))
    parser.add_argument("--size", choices=["1080p", "4k"], default="1080p")
    args = parser.parse_args()
    WIDTH, HEIGHT = (1920, 1080) if args.size == "1080p" else (3840, 2160)

    cap = args.scratch / "captures"
    plates = args.scratch / "story_plates"
    score = ROOT / "assets" / "animations" / "muxaro-score.wav"
    required = [
        cap / "home.webm",
        cap / "plate_home_studio_box.png",
        cap / "video_trim.webm",
        cap / "plate_audio_daw.png",
        cap / "plate_copilot_done.png",
        cap / "plate_home_privacy.png",
        plates / "story_06.webm",
        cap / "plate_home_hero.png",
        score,
    ]
    require_assets(required)

    work = ROOT / "assets" / "animations" / ".bangalore-launch-work"
    work.mkdir(parents=True, exist_ok=True)
    clips: list[Path] = []

    opening = work / "01_open.mp4"
    make_dark_plate(opening, 3.0, "The workday starts everywhere.", "BERHAMPUR, ODISHA / 08:47")
    clips.append(opening)

    plan = [
        ("video", cap / "home.webm", 0.6, 4.2),
        ("plate", cap / "plate_home_studio_box.png", 3.0, 0.52, 0.54),
        ("video", cap / "video_trim.webm", 2.0, 4.0),
        ("plate", cap / "plate_audio_daw.png", 3.8, 0.50, 0.58),
        ("plate", cap / "plate_copilot_done.png", 4.0, 0.55, 0.55),
        ("plate", cap / "plate_home_privacy.png", 3.8, 0.50, 0.45),
        ("video", plates / "story_06.webm", 0.1, 4.0),
        ("plate", cap / "plate_home_hero.png", 3.0, 0.50, 0.42),
    ]

    for index, item in enumerate(plan, start=2):
        out = work / f"{index:02d}_{item[0]}.mp4"
        if item[0] == "video":
            _, src, start, duration = item
            make_video_clip(out, src, start, duration)
        else:
            _, src, duration, fx, fy = item
            make_plate_clip(out, src, duration, fx, fy)
        clips.append(out)

    ending = work / "10_end.mp4"
    make_end_plate(ending, 3.0)
    clips.append(ending)

    raw = work / "muxaro-bangalore-launch-picture.mp4"
    concat(clips, raw, work)
    out_dir = ROOT / "assets" / "animations"
    final = out_dir / f"muxaro-bangalore-launch-{args.size}-en.mp4"
    mux(raw, score, final)
    web = ROOT / "apps" / "web" / "public" / "film" / "muxaro-bangalore-launch-web.mp4"
    web.parent.mkdir(parents=True, exist_ok=True)
    if args.size == "1080p":
        shutil.copy2(final, web)
    inspect_and_stills(final, out_dir)
    print(f"Wrote {final}")
    print(f"Wrote {web}")


if __name__ == "__main__":
    main()

