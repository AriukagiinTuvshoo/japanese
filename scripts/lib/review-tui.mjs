/**
 * MN хяналтын терминалын гадаргуу.
 * ------------------------------------------------------------------
 * Зорилго: хянагч файл ухахгүй, нэг дэлгэцээс шийдвэр гаргана.
 * Нэг карт = нэг үг: япон үг, уншлага, англи утга, одоогийн монгол
 * драфт, жишээ өгүүлбэр, ижил үгэнд байгаа зөрчилтэй утгын тоо.
 *
 * Гадаргуу нь renderCard() (цэвэр функц) + runReviewSession() (TTY loop).
 * renderCard-ийг `--self-test` шалгана: мөрүүд өргөнөөс хэтрэхгүй,
 * шаардлагатай талбарууд бүгд харагдана.
 */
import { emitKeypressEvents } from "node:readline";

const WIDE_RANGES = [
  [0x1100, 0x115f],
  [0x2e80, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe6f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
];

/** Терминал дээрх бодит өргөн: CJK тэмдэгт 2 нүд эзэлнэ. */
export function displayWidth(text) {
  let width = 0;
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0) ?? 0;
    const wide = WIDE_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
    width += wide ? 2 : 1;
  }
  return width;
}

export function truncate(text, max) {
  if (max <= 0) return "";
  if (displayWidth(text) <= max) return text;
  let out = "";
  let width = 0;
  for (const ch of String(text)) {
    const w = displayWidth(ch);
    if (width + w > max - 1) break;
    out += ch;
    width += w;
  }
  return `${out}…`;
}

/** Өргөнөөр нь хуваана. Япон текстэд зай байхгүй тул тэмдэгтээр таслана. */
export function wrap(text, width) {
  const lines = [];
  let line = "";
  let lineWidth = 0;
  for (const ch of String(text)) {
    if (ch === "\n") {
      lines.push(line);
      line = "";
      lineWidth = 0;
      continue;
    }
    const w = displayWidth(ch);
    if (lineWidth + w > width) {
      lines.push(line);
      line = ch === " " ? "" : ch;
      lineWidth = ch === " " ? 0 : w;
      continue;
    }
    line += ch;
    lineWidth += w;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

const LABELS = { en: "EN", mn: "MN", ex: "ex" };

function field(label, text, width) {
  const prefix = ` ${LABELS[label]} · `;
  const body = wrap(String(text || "—"), width - displayWidth(prefix));
  return body.map((line, i) => (i === 0 ? prefix + line : " ".repeat(displayWidth(prefix)) + line));
}

/**
 * @param {{
 *   word: string, reading: string, level: string, pos?: string,
 *   index: number, total: number, remaining?: number,
 *   english: string[], candidate: string,
 *   examples: {ja: string, mn?: string}[], conflicts?: number,
 *   buffer?: string | null,
 * }} item
 * @param {number} width
 * @returns {string[]} мөрүүд (өргөнөөс хэтрэхгүй)
 */
export function renderCard(item, width = 68) {
  const rule = "─".repeat(width);
  const lines = [];

  const remaining = item.remaining != null ? ` · үлдсэн ${item.remaining}` : "";
  lines.push(truncate(`MN хяналт · ${item.level} · ${item.index}/${item.total}${remaining}`, width));
  lines.push(rule);

  const meta = [item.reading, item.level, item.pos].filter(Boolean).join(" · ");
  const head = ` ${item.word}`;
  lines.push(truncate(`${head}   ${meta}`, width));
  lines.push("");

  if (item.english?.length) lines.push(...field("en", item.english.join("; "), width));
  lines.push(...field("mn", item.candidate, width));

  for (const ex of (item.examples ?? []).slice(0, 2)) {
    lines.push(...field("ex", ex.ja, width));
    if (ex.mn) lines.push(...field("mn", ex.mn, width));
  }

  if (item.conflicts) {
    lines.push(truncate(` ⚠ ижил үгэнд ${item.conflicts + 1} өөр монгол утга байна`, width));
  }

  lines.push(rule);
  if (item.buffer != null) {
    lines.push(truncate(` MN> ${item.buffer}▌`, width));
    lines.push(truncate(" [Enter] хадгалах · [Esc] цуцлах", width));
  } else {
    lines.push(truncate(" [Enter] зөв · [e] засах · [r] татгалзах · [s] алгасах · [q] гарах", width));
  }
  return lines.map((line) => truncate(line, width));
}

/**
 * TTY loop. `decide(id, {status, value})` нь шийдвэрийг шууд хадгална
 * (буцаах promise). Гадаргуу нь зөвхөн дарааллыг удирдана.
 */
export async function runReviewSession({ queue, decide, input = process.stdin, output = process.stdout, width = 68 }) {
  if (!input.isTTY) {
    throw new Error("`review` нь интерактив терминал шаардана (TTY). Скриптээс `list` эсвэл `packet` ашиглана уу.");
  }
  if (!queue.length) {
    output.write("Хянах зүйл алга — бүгд reviewed эсвэл rejected байна.\n");
    return { accepted: 0, edited: 0, rejected: 0, skipped: 0 };
  }

  const stats = { accepted: 0, edited: 0, rejected: 0, skipped: 0 };
  let index = 0;
  let buffer = null;

  const draw = () => {
    output.write("\x1b[2J\x1b[H");
    output.write(
      `${renderCard({ ...queue[index], index: index + 1, total: queue.length, remaining: queue.length - index - 1, buffer }, width).join("\n")}\n`,
    );
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      input.removeListener("keypress", onKey);
      if (input.isTTY) input.setRawMode(false);
      input.pause();
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(stats);
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const advance = () => {
      index += 1;
      buffer = null;
      if (index >= queue.length) {
        finish();
        return;
      }
      draw();
    };
    const save = (status, value) => {
      Promise.resolve(decide(queue[index].id, { status, value }))
        .then(() => {
          if (status === "reviewed") stats.accepted += 1;
          if (status === "rejected") stats.rejected += 1;
          advance();
        })
        .catch(fail);
    };

    const onKey = (str, key) => {
      if (key?.ctrl && key.name === "c") {
        finish();
        return;
      }
      if (buffer != null) {
        if (key?.name === "escape") {
          buffer = null;
          draw();
          return;
        }
        if (key?.name === "return") {
          const value = buffer.trim();
          if (!value) return;
          stats.edited += 1;
          save("reviewed", value);
          return;
        }
        if (key?.name === "backspace") {
          buffer = [...buffer].slice(0, -1).join("");
          draw();
          return;
        }
        if (str && !key?.ctrl && !key?.meta) {
          buffer += str;
          draw();
        }
        return;
      }

      switch (key?.name) {
        case "q":
          finish();
          return;
        case "return":
        case "space":
          save("reviewed", undefined);
          return;
        case "e":
          buffer = "";
          draw();
          return;
        case "r":
          save("rejected", undefined);
          return;
        case "s":
          stats.skipped += 1;
          advance();
          return;
        default:
          return;
      }
    };

    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    input.on("keypress", onKey);
    draw();
  });
}

/** CI-д ажиллах хямд шалгалт: renderCard нь өргөн, агуулгын гэрээгээ биелүүлэх ёстой. */
export function selfTest() {
  const fail = (message) => {
    throw new Error(`review TUI self-test: ${message}`);
  };
  const item = {
    word: "拾う",
    reading: "ひろう",
    level: "N5",
    pos: "v",
    index: 3,
    total: 40,
    remaining: 37,
    english: ["to pick up", "to find"],
    candidate: "таамаг, урьдчилан мэдэгдэх",
    examples: [
      { ja: "彼は財布を拾って交番に届けた。", mn: "Тэр түрийвчээ олж цагдаад өгсөн." },
      { ja: "道で百円玉を拾った。", mn: "Зам дээр 100 иений зоос олсон." },
      { ja: "Гурав дахь жишээ харагдах ёсгүй。", mn: "—" },
    ],
    conflicts: 2,
  };

  for (const width of [40, 68]) {
    const lines = renderCard(item, width);
    for (const line of lines) {
      if (displayWidth(line) > width) fail(`мөр өргөнөөс хэтэрсэн (${displayWidth(line)} > ${width}): ${line}`);
    }
    const text = lines.join("\n");
    for (const needle of ["拾う", "ひろう", "to pick up", "таамаг", "彼は財布を", "3 өөр", "Enter"]) {
      if (!text.includes(needle)) fail(`«${needle}» харагдах ёстой`);
    }
    if (text.includes("Гурав дахь")) fail("3 дахь жишээ таслагдах ёстой");
  }

  const editing = renderCard({ ...item, buffer: "олох" }, 68).join("\n");
  if (!editing.includes("MN> олох") || !editing.includes("хадгалах")) fail("засах горим буруу");

  if (displayWidth(truncate("あ".repeat(50), 21)) > 21) fail("truncate өргөнөөс хэтэрсэн");
}
