/**
 * TTS PLAYER — тоглуулах/түр зогсоох, мөр давтах, хурд, scrubber.
 *
 * iOS: `speak()` нь зөвхөн click handler дотор дуудагдана (autoplay хориотой).
 * Статик `audioSrc` байвал түүнийг, байхгүй бол хөтчийн ja-JP дуу хоолойг
 * ашиглана — хоёулаа ижил `rate`-тай.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { LISTENING_SPEEDS, clampLine, lineProgress, type ListeningSpeed, type TtsLesson } from "../lib/ttsLesson";
import { playAudio, speak, stopSpeech, type SpeakHandle, ttsText } from "../lib/tts";
import { Button } from "./ui";
import { useStore } from "../lib/store";
import { ui } from "../lib/i18n";

export interface LessonPlayer {
  index: number;
  playing: boolean;
  speed: ListeningSpeed;
  setSpeed: (speed: ListeningSpeed) => void;
  playFrom: (index: number) => void;
  toggle: () => void;
  replay: () => void;
  prev: () => void;
  next: () => void;
  stop: () => void;
}

/** Хичээлийн тоглуулагчийн төлөв — page болон player хоёулаа ашиглана. */
export function useLessonPlayer(lesson: TtsLesson | null, onFinish?: () => void): LessonPlayer {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState<ListeningSpeed>(1);
  const handle = useRef<SpeakHandle | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const speedRef = useRef<ListeningSpeed>(1);
  speedRef.current = speed;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;

  const stop = useCallback(() => {
    handle.current?.cancel();
    handle.current = null;
    stopSpeech();
    setPlaying(false);
  }, []);

  const playRef = useRef<(i: number) => void>(() => {});
  playRef.current = (i: number) => {
    const current = lessonRef.current;
    if (!current || current.lines.length === 0) return;
    const at = clampLine(i, current.lines.length);
    handle.current?.cancel();
    stopSpeech();
    setIndex(at);
    setPlaying(true);
    const line = current.lines[at];
    const opts = {
      rate: speedRef.current,
      onEnd: () => {
        if (at + 1 < current.lines.length) playRef.current(at + 1);
        else { setPlaying(false); finishRef.current?.(); }
      },
      onError: () => setPlaying(false),
    };
    // MP3 байвал түүнийг, байхгүй үед л хөтчийн ja-JP TTS-ийг ашиглана.
    handle.current = playAudio(line.audioSrc, opts) ?? speak(line.ttsText ?? ttsText(line.jp), opts);
  };

  const playFrom = useCallback((i: number) => playRef.current(i), []);

  const toggle = useCallback(() => {
    if (playing) { stop(); return; }
    playRef.current(index);
  }, [index, playing, stop]);

  const replay = useCallback(() => playRef.current(index), [index]);

  const prev = useCallback(() => {
    const n = lessonRef.current?.lines.length ?? 1;
    playRef.current(Math.max(0, Math.min(index, n - 1) - 1));
  }, [index]);

  const next = useCallback(() => {
    const n = lessonRef.current?.lines.length ?? 1;
    playRef.current(Math.min(n - 1, index + 1));
  }, [index]);

  const setSpeed = useCallback((nextSpeed: ListeningSpeed) => {
    setSpeedState(nextSpeed);
    speedRef.current = nextSpeed;
    if (playing) {
      // Ижил мөрийг шинэ хурдаар дахин эхлүүлнэ.
      window.setTimeout(() => playRef.current(index), 0);
    }
  }, [index, playing]);

  useEffect(() => () => {
    handle.current?.cancel();
    stopSpeech();
  }, []);

  useEffect(() => { setIndex(0); setPlaying(false); handle.current?.cancel(); stopSpeech(); }, [lesson?.id]);

  return { index, playing, speed, setSpeed, playFrom, toggle, replay, prev, next, stop };
}

export function TtsPlayer({
  lesson, player, blind = false,
}: { lesson: TtsLesson; player: LessonPlayer; blind?: boolean }) {
  const { doc } = useStore();
  const t = ui[doc.profile.language ?? "mn"];
  const total = lesson.lines.length;
  const pct = Math.round(lineProgress(player.index, total) * 100);
  const mins = Math.max(1, Math.ceil(lesson.durationSec / 60));

  return (
    <div className="rounded-2xl border border-sumi-900/10 bg-washi-50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={player.toggle}
          aria-label={player.playing ? t.ttsPause : t.ttsPlay}
          className={cn(
            "grid h-14 w-14 shrink-0 place-items-center rounded-full text-reading font-bold text-white transition",
            player.playing ? "bg-sumi-800 hover:bg-sumi-900" : "bg-shu-500 hover:bg-shu-600",
          )}
        >
          {player.playing ? "❚❚" : "▶"}
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-caption font-bold text-sumi-500">
            {t.ttsLineOf(player.index + 1, total, mins)}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sumi-900/10" aria-hidden>
            <div className="h-full rounded-full bg-shu-500 transition-[width] duration-200" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" onClick={player.prev} disabled={player.index === 0} aria-label={t.ttsPrev}>⏮</Button>
          <Button size="icon" variant="outline" onClick={player.replay} aria-label={t.ttsReplay}>↺</Button>
          <Button size="icon" variant="outline" onClick={player.next} disabled={player.index >= total - 1} aria-label={t.ttsNext}>⏭</Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-caption font-bold text-sumi-500">{t.ttsSpeed}</span>
        <div className="flex items-center gap-1 rounded-xl bg-sumi-900/5 p-1" role="group" aria-label={t.ttsSpeedLabel}>
          {LISTENING_SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => player.setSpeed(s)}
              aria-pressed={player.speed === s}
              className={cn(
                "min-h-11 min-w-11 rounded-lg px-2.5 font-mono text-caption font-bold transition sm:min-h-9",
                player.speed === s ? "bg-white text-sumi-900 shadow-sm" : "text-sumi-500 hover:text-sumi-800",
              )}
            >
              {s === 1 ? "1.0×" : `${s}×`}
            </button>
          ))}
        </div>
        <label className="ml-auto flex min-w-[140px] flex-1 items-center gap-2 text-caption text-sumi-500">
          <span className="sr-only">{t.ttsPickLine}</span>
          <input
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            step={1}
            value={player.index}
            onChange={(e) => player.playFrom(Number(e.target.value))}
            className="h-1.5 w-full accent-[var(--color-shu-500)]"
            aria-label={t.ttsAudioLine}
          />
        </label>
      </div>

      {blind ? (
        <p className="mt-3 rounded-xl bg-sumi-900/[0.04] px-3 py-2 text-small leading-relaxed text-sumi-500">
          {t.ttsBlindNote}
        </p>
      ) : null}
    </div>
  );
}
