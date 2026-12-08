/**
 * TTS АДАПТЕР — статик аудио эсвэл хөтчийн `speechSynthesis`.
 * ------------------------------------------------------------------
 * · `audioSrc` байвал HTMLAudioElement (тоглуулах хурд, ended event).
 * · Байхгүй бол ja-JP хөтчийн дуу хоолой. iOS дээр `speak()`-ыг ЗӨВХӨН
 *   хэрэглэгчийн шууд үйлдэл (click) дотор дуудна — playLine() нь тэгж
 *   ажиллана; автомат `useEffect` дуудахгүй.
 * · SSR/тестэд `window` байхгүй тул бүх функц аюулгүй буцаана.
 */

export interface SpeakHandle {
  cancel: () => void;
}

export interface PlayOptions {
  rate?: number;
  onEnd?: () => void;
  onError?: () => void;
}

export function speechAvailable(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined";
}

/** Япон хэлний хоолой байгаа эсэх (iOS Safari заримдаа хоосон). */
export function japaneseVoiceAvailable(): boolean {
  if (!speechAvailable()) return false;
  const voices = window.speechSynthesis.getVoices?.() ?? [];
  return voices.length === 0 || voices.some((v) => /ja[-_]?JP/i.test(v.lang));
}

/** Яриаг зогсооно (шинэ мөр эхлэхийн өмнө). */
export function stopSpeech(): void {
  if (!speechAvailable()) return;
  try { window.speechSynthesis.cancel(); } catch { /* iOS-ийн чимээгүй алдаа */ }
}

/**
 * Нэг мөрийг уншина. `onEnd` нь дуусах/цуцлагдах үед нэг л удаа дуудагдана.
 * `SpeechSynthesisUtterance` дэмжигдэхгүй бол `onError`.
 */
export function speak(text: string, opts: PlayOptions = {}): SpeakHandle {
  if (!speechAvailable()) { opts.onError?.(); return { cancel: () => {} }; }
  stopSpeech();
  const u = new window.SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  u.rate = Math.min(2, Math.max(0.5, opts.rate ?? 1));
  let done = false;
  const finish = () => { if (!done) { done = true; opts.onEnd?.(); } };
  u.onend = finish;
  u.onerror = () => { if (!done) { done = true; opts.onError?.(); } };
  window.speechSynthesis.speak(u);
  return {
    cancel: () => {
      if (done) return;
      done = true;
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    },
  };
}

/** Статик аудио мөрийг тоглуулна; `audioSrc` байхгүй бол null. */
export function playAudio(src: string | null | undefined, opts: PlayOptions = {}): { cancel: () => void } | null {
  if (!src || typeof Audio === "undefined") return null;
  const audio = new Audio(src);
  audio.playbackRate = Math.min(2, Math.max(0.5, opts.rate ?? 1));
  let ended = false;
  audio.onended = () => { if (!ended) { ended = true; opts.onEnd?.(); } };
  audio.onerror = () => { if (!ended) { ended = true; opts.onError?.(); } };
  void audio.play().catch(() => { if (!ended) { ended = true; opts.onError?.(); } });
  return {
    cancel: () => {
      if (ended) return;
      ended = true;
      audio.pause();
      audio.currentTime = 0;
    },
  };
}

/** `{漢字|かんじ}` markup-гүй цэвэр текст — TTS-д япон фуриганыг уншуулахгүй. */
export function ttsText(jp: string): string {
  return jp.replace(/\{([^|{}]+)\|[^}]+\}/g, "$1");
}
