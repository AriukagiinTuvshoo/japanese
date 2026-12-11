/**
 * СОНСГОЛЫН TTS ТЕКСТ — цэвэр helper-ууд (тестлагдах, DOM/fs-гүй).
 * `scripts/listening-tts.mjs` болон unit тест хоёулаа үүнийг ашиглана.
 */

/** `{漢字|かんじ}` → `漢字` — TTS-д фуригана орохгүй. */
export const stripRuby = (markup) => markup.replace(/\{([^|{}]+)\|[^}]+\}/g, "$1");

/** Япон (кана/ханз) үсгийн хүрээ — зай цэвэрлэхэд ашиглана. */
const JA_CHAR = "\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uff66-\\uff9f";
const JA_GAP = new RegExp(`(?<=[${JA_CHAR}]) (?=[${JA_CHAR}])`, "g");
const JA_PUNCT = / ?([、。！？!?「」『』（）()]) ?/g;

/**
 * TTS-д бэлэн энгийн текст — static MP3 болон хөтчийн TTS хоёулаа үүнийг уншина.
 * · ruby-г задална: `{漢字|かんじ}` → `漢字`
 * · олон зайг нэг болгоно
 * · япон үсгийн хоорондын зайг авна: `そのほか の ご案内` → `そのほかのご案内`
 * · цэг таслалын эргэн тойрны зайг авна
 * Латин үг, тоо хоорондын зайг хөндөхгүй.
 */
export function ttsPlainText(markup) {
  return stripRuby(String(markup ?? ""))
    .replace(/\s+/g, " ")
    .replace(JA_GAP, "")
    .replace(JA_PUNCT, "$1")
    .trim();
}
