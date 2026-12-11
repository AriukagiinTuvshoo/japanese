#!/usr/bin/env python3
"""СОНСГОЛЫН ХИЧЭЭЛ — СТАТИК MP3 ҮҮСГЭГЧ (edge-tts).

`public/data/listening/lessons.json` → `public/audio/listening/<lessonId>/NN.mp3`

Хоолой нь мөрийн индексээр ээлжилнэ:
  0, 2, 4 … → ja-JP-NanamiNeural (эмэгтэй)
  1, 3, 5 … → ja-JP-KeitaNeural  (эрэгтэй)
Тиймээс хичээл бүр хоёр хүний яриа шиг сонсогдоно.

Текст нь `line.ttsText` (build-ийн цэвэрлэсэн текст). Байхгүй бол `line.jp`-ээс
ruby, илүү зайг энэ скрипт өөрөө цэвэрлэнэ — `scripts/generate-listening-audio.py`
нь `scripts/listening-tts.mjs`-ийн `ttsPlainText()`-тай ижил дүрэм баримтална.

Ашиглах:
  pip install edge-tts
  python scripts/generate-listening-audio.py                  # бүх хичээл, байгаа MP3-ыг алгасна
  python scripts/generate-listening-audio.py --force          # бүгдийг дахин бичнэ
  python scripts/generate-listening-audio.py --lesson listen-n2-meeting
  python scripts/generate-listening-audio.py --rate +10%      # бага зэрэг хурдан
  python scripts/generate-listening-audio.py --dry-run        # зөвхөн төлөвлөгөө

MP3 үүсгэсний дараа `npm run listening:build` ажиллуулна — build нь файл байгаа
эсэхийг шалгаж, `audioSrc` талбарыг бичнэ. Файл байхгүй мөрөнд хөтчийн
ja-JP TTS fallback хэвээр ажиллана.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public" / "data" / "listening" / "lessons.json"
OUT_DIR = ROOT / "public" / "audio" / "listening"

VOICES = ("ja-JP-NanamiNeural", "ja-JP-KeitaNeural")

RUBY = re.compile(r"\{([^|{}]+)\|[^}]+\}")
JA_CHAR = "\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff66-\uff9f"
JA_GAP = re.compile(rf"(?<=[{JA_CHAR}]) (?=[{JA_CHAR}])")
JA_PUNCT = re.compile(r" ?([、。！？!?「」『』（）()]) ?")
SPACES = re.compile(r"\s+")


def plain_text(markup: str) -> str:
    """`{漢字|かんじ}` → `漢字`, илүү зайг авна (JS `ttsPlainText()`-тэй ижил)."""
    text = RUBY.sub(r"\1", markup or "")
    text = SPACES.sub(" ", text)
    text = JA_GAP.sub("", text)
    text = JA_PUNCT.sub(r"\1", text)
    return text.strip()


def voice_for(index: int) -> str:
    return VOICES[index % len(VOICES)]


def audio_path(lesson_id: str, index: int) -> Path:
    return OUT_DIR / lesson_id / f"{index + 1:02d}.mp3"


def load_lessons(source: Path) -> list[dict]:
    try:
        raw = json.loads(source.read_text(encoding="utf-8"))
    except FileNotFoundError:
        sys.exit(f"✗ {source.relative_to(ROOT)} байхгүй — эхлээд `npm run listening:build` ажиллуулна уу")
    except json.JSONDecodeError as error:
        sys.exit(f"✗ {source.relative_to(ROOT)} JSON эвдэрсэн: {error}")
    lessons = raw.get("lessons") if isinstance(raw, dict) else raw
    if not isinstance(lessons, list) or not lessons:
        sys.exit(f"✗ {source.relative_to(ROOT)}: lessons массив хоосон")
    return lessons


async def synth(text: str, voice: str, dest: Path, rate: str) -> None:
    import edge_tts  # pip install edge-tts

    dest.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    await communicate.save(str(dest))


def main() -> int:
    parser = argparse.ArgumentParser(description="Сонсголын хичээлийн MP3 үүсгэнэ (edge-tts).")
    parser.add_argument("--lesson", action="append", metavar="ID", help="зөвхөн энэ хичээл (давтаж болно)")
    parser.add_argument("--force", action="store_true", help="байгаа MP3 байсан ч дахин үүсгэнэ")
    parser.add_argument("--rate", default="+0%", help="ярианы хурд, жишээ нь +10%% / -10%%")
    parser.add_argument("--dry-run", action="store_true", help="файл бичихгүй, төлөвлөгөө хэвлэнэ")
    args = parser.parse_args()

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        sys.exit("✗ edge-tts суулгаагүй байна — `pip install edge-tts` ажиллуулна уу")

    lessons = load_lessons(SOURCE)
    if args.lesson:
        wanted = set(args.lesson)
        lessons = [l for l in lessons if l.get("id") in wanted]
        missing = wanted - {l.get("id") for l in lessons}
        if missing:
            sys.exit(f"✗ хичээл олдсонгүй: {', '.join(sorted(missing))}")
        if not lessons:
            sys.exit("✗ сонгосон хичээл байхгүй")

    jobs: list[tuple[str, Path, str, int]] = []
    skipped = 0
    for lesson in lessons:
        lesson_id = str(lesson.get("id", ""))
        for index, line in enumerate(lesson.get("lines", [])):
            text = line.get("ttsText") or plain_text(line.get("jp", ""))
            if not text:
                print(f"  · {lesson_id} #{index + 1}: текст хоосон — алгаслаа")
                skipped += 1
                continue
            dest = audio_path(lesson_id, index)
            if dest.exists() and not args.force:
                skipped += 1
                continue
            jobs.append((lesson_id, dest, text, index))

    print(f"хичээл {len(lessons)} · үүсгэх {len(jobs)} · алгасах {skipped}")
    if args.dry_run:
        for lesson_id, dest, text, index in jobs:
            print(f"  {dest.relative_to(ROOT).as_posix()}  [{voice_for(index)}]  {text}")
        return 0
    if not jobs:
        print("→ Бүх MP3 бэлэн. Дахин үүсгэх бол --force нэмнэ үү.")
        return 0

    async def run() -> int:
        failed = 0
        for done, (lesson_id, dest, text, index) in enumerate(jobs, 1):
            voice = voice_for(index)
            label = dest.relative_to(ROOT).as_posix()
            try:
                await synth(text, voice, dest, args.rate)
                size = dest.stat().st_size // 1024
                print(f"  ✓ [{done}/{len(jobs)}] {label} · {voice} · {size} KB")
            except Exception as error:  # сүлжээ/квот алдаа — бусад файлыг үргэлжлүүлнэ
                failed += 1
                print(f"  ✗ [{done}/{len(jobs)}] {label}: {error}")
        return failed

    failed = asyncio.run(run())
    print(f"\n→ {len(jobs) - failed} MP3 бэлэн, {failed} алдаа")
    if failed:
        return 1
    print("→ `npm run listening:build` ажиллуулбал lessons.json-д audioSrc бичигдэнэ.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        sys.exit("\nТаслагдлаа.")
