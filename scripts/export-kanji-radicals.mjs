#!/usr/bin/env node
/**
 * KANJIDIC2-оос ханзны радикалыг экспортолно.
 * ------------------------------------------------------------------
 * jamdict.db (KANJIDIC2) дотор `radical` хүснэгт нь радикалын дугаарыг
 * (classical, 1–214) хадгална. Дугаарыг ханз болгохдоо:
 *   · эхлээд KANJIDIC2-ийн радикалын нэрнээс (rad_name) гарсан япон
 *     хэлбэрийг (氵, 扌, 艸) ашиглана;
 *   · байхгүй бол Юникодын Kangxi Radicals блокоос (U+2F00 + n − 1)
 *     NFKC-ээр хөрвүүлнэ.
 *
 * Гаралт: content/kanji-radicals.json  { "<ханз>": "<радикал>" }
 * Зөвхөн аппын өгөгдөлд радикалгүй байгаа ханзуудыг бичнэ.
 *
 * Ажиллуулах: npm run data:radicals:export
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = path.resolve(process.env.JAMDICT_DB ?? path.join(ROOT, ".cache/sources/jamdict-data/jamdict.db"));
const OUT = path.join(ROOT, "content/kanji-radicals.json");
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];

if (!fs.existsSync(DB)) {
  console.error(`✗ KANJIDIC2 сан олдсонгүй: ${path.relative(ROOT, DB)} — эхлээд npm run data:fetch`);
  process.exit(1);
}

/** Радикал нь нэг ханз (эсвэл Kangxi radical блокийн тэмдэгт) байх ёстой. */
const isRadChar = (value) =>
  typeof value === "string" && /^[\u2E80-\u2FFF\u3400-\u9FFF\uF900-\uFAFF]$/u.test(value);

const missing = [];
for (const lv of LEVELS) {
  const file = path.join(ROOT, `public/data/kanji/${lv}.json`);
  for (const kanji of JSON.parse(fs.readFileSync(file, "utf8"))) {
    // Хоосон эсвэл англи нэрээр ("Mouth") хадгалагдсан радикалыг дахин гаргана.
    if (!isRadChar(kanji.rad)) missing.push(kanji.k);
  }
}

const script = `
import json, re, sqlite3, sys, unicodedata
CJK = re.compile(r'^[\u2E80-\u2FFF\u3400-\u9FFF\uF900-\uFAFF]$')

def radical_char(number, literal):
    """KANJIDIC2-ийн literal зарим радикалд англи нэр ("Mouth") байдаг.
    Ханз биш бол классик дугаараас Kangxi блокоор NFKC хөрвүүлнэ."""
    if literal and CJK.match(literal):
        return literal
    return unicodedata.normalize('NFKC', chr(0x2F00 + int(number) - 1))

db, chars = sys.argv[1], json.loads(sys.argv[2])
con = sqlite3.connect(db)
cur = con.cursor()
cur.execute("""select r.value, ch.literal from rad_name n
               join character ch on ch.ID = n.cid
               join radical r on r.cid = ch.ID and r.rad_type = 'classical'""")
known = {}
for number, literal in cur.fetchall():
    known.setdefault(number, literal)
out = {}
for ch in chars:
    cur.execute("""select r.value from character ch
                   join radical r on r.cid = ch.ID and r.rad_type = 'classical'
                   where ch.literal = ?""", (ch,))
    row = cur.fetchone()
    if not row:
        continue
    number = int(row[0])
    out[ch] = radical_char(number, known.get(str(number)))
sys.stdout.write(json.dumps(out, ensure_ascii=True))
`;

const python = ["python3", "python"].find((command) => {
  try {
    execFileSync(command, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
});
if (!python) {
  console.error("✗ Python олдсонгүй (python3/python)");
  process.exit(1);
}

const raw = execFileSync(python, ["-c", script, DB, JSON.stringify(missing)], {
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
  env: { ...process.env, PYTHONIOENCODING: "utf-8" },
});
const map = JSON.parse(raw);
const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b, "ja")));
fs.writeFileSync(OUT, `${JSON.stringify(sorted, null, 2)}\n`, "utf8");

const unresolved = missing.filter((k) => !map[k]);
console.log(`радикалгүй ханз: ${missing.length} → олдсон ${Object.keys(map).length}`);
if (unresolved.length) console.log(`  ⚠ KANJIDIC2-д байхгүй: ${unresolved.length} (${unresolved.slice(0, 10).join(" ")})`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
