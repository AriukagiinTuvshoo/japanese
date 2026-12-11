/**
 * Дүрмийн бүтцийн томьёоны (Noun + に + 行く) монгол шошго.
 * Зөвхөн дүрмийн дэлгэрэнгүй хуудас ашигладаг тул тусдаа модуль —
 * энэ нь үндсэн bundle-д орохгүй.
 */
import type { Language } from "./i18n";

const STRUCTURE_LABELS: Record<string, string> = {
  "short form": "богино хэлбэр",
  "group 1: final u → e": "1-р бүлэг: эцсийн u → e",
  "group 1: final u → o": "1-р бүлэг: эцсийн u → o",
  "potential of the same verb": "мөн үйл үгийн боломжийн хэлбэр",
  "number + counter": "тоо + тоолуур",
  "ichidan verbs": "ичидан үйл үг",
  "group 1": "1-р бүлэг",
  "group 2": "2-р бүлэг",
  "一 + counter": "一 + тоолуур",
  counter: "тоолуур",
  "verb-nai stem": "үйл үг-ийн ない үндэс",
  "verb-volitional": "үйл үг (хүсэлтийн хэлбэр)",
  "verb-plain": "үйл үг (энгийн хэлбэр)",
  "verb-dict": "үйл үг (толь хэлбэр)",
  "verb-stem": "үйл үг-ийн үндэс",
  "verb-te": "үйл үг-て",
  "verb-ta": "үйл үг-た",
  "verb-nai": "үйл үг-ない",
  "verb-ba": "үйл үг-ば",
  "i-adj stem": "い-тэмдэг үгийн үндэс",
  "i-adj-ku": "い-тэмдэг үг-く",
  "i-adj": "い-тэмдэг үг",
  "na-adj": "な-тэмдэг үг",
  "question word": "асуултын үг",
  noun: "нэр үг",
  sentence: "өгүүлбэр",
  "potential form": "боломжийн хэлбэр",
  "same verb": "мөн үйл үг",
  giver: "өгөгч",
  receiver: "хүлээн авагч",
  quantity: "хэмжээ",
  number: "тоо",
  particle: "холбох үг",
  plain: "энгийн",
};

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const KEYS = Object.keys(STRUCTURE_LABELS).sort((a, b) => b.length - a.length);

/** `Noun + は` → `Нэр үг + は` (en горимд хэвээр). */
export function structureLabel(form: string, language: Language = "mn") {
  if (!form || language === "en") return form;
  let out = form;
  for (const key of KEYS) {
    out = out.replace(new RegExp(`\\b${escapeRegExp(key)}\\b`, "gi"), STRUCTURE_LABELS[key]);
  }
  return out.charAt(0).toLocaleUpperCase() + out.slice(1);
}
