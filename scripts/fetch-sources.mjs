#!/usr/bin/env node
/**
 * Эх өгөгдлийг татах.
 * ------------------------------------------------------------------
 * Nihongo Dōjō нь контентоо өөрөө зохиодоггүй — бүх мэдээлэл нь
 * лицензтэй, эх сурвалжтай (provenance) нээлттэй сангуудаас импортлогддог.
 *
 *   OpenJLPT          JLPT N5–N1 үг / ханз / дүрэм + жишээ өгүүлбэр
 *   kanji-data        Ханзны бүрэн шинж чанар (Jōyō, зурлага, давтамж)
 *   KanjiVG           Ханз бичих дарааллын вектор зураг
 *   JMdict (jamdict)  Япон–Англи толь (өргөтгөсөн үгийн сан)
 *
 * Монгол хэлний давхарга (content/mn-*.json) нь энэ скриптоос хамааралгүй,
 * гараар хянагдсан контент юм.
 *
 * Ажиллуулах:  npm run data:fetch
 */
import { createWriteStream } from "node:fs";
import { cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(ROOT, ".cache", "sources");
const LOG = path.join(CACHE, "sources.lock.json");

/** Татах зүйлсийн бүртгэл. `sha` хоосон бол эхний таталтад бөглөгдөнө. */
const SOURCES = [
  {
    id: "openjlpt",
    name: "OpenJLPT",
    url: "https://codeload.github.com/evanclan/OpenJLPT/tar.gz/refs/heads/main",
    archive: "openjlpt.tar.gz",
    dir: "openjlpt",
    license: "CC-BY-SA-4.0",
    homepage: "https://github.com/evanclan/OpenJLPT",
    note: "JLPT N5–N1 үгийн сан, ханз, дүрэм. Дотоод эх: tanos.co.uk (CC BY), JMdict, KANJIDIC2, Tatoeba (CC BY 2.0 FR).",
  },
  {
    id: "kanji-data",
    name: "kanji-data",
    url: "https://codeload.github.com/davidluzgouveia/kanji-data/tar.gz/refs/heads/master",
    archive: "kanji-data.tar.gz",
    dir: "kanji-data",
    license: "MIT",
    homepage: "https://github.com/davidluzgouveia/kanji-data",
    note: "13,108 ханзны зурлага, зэрэг, давтамж, он/кун уншлага, JLPT түвшин.",
  },
  {
    id: "kanjivg",
    name: "KanjiVG",
    url: "https://codeload.github.com/KanjiVG/kanjivg/tar.gz/refs/heads/master",
    archive: "kanjivg.tar.gz",
    dir: "kanjivg",
    license: "CC-BY-SA-3.0",
    homepage: "https://kanjivg.tagaini.net/",
    note: "Ханз бүрийн зурлагын вектор зам — бичих дараалал ба чиглэлийн мэдээлэл.",
  },
  {
    id: "jmdict",
    name: "JMdict (jamdict-data)",
    url: "https://files.pythonhosted.org/packages/source/j/jamdict-data/jamdict_data-1.5.tar.gz",
    archive: "jamdict-data.tar.gz",
    dir: "jamdict-data",
    license: "MIT (багц) / CC-BY-SA-4.0 (JMdict өгөгдөл)",
    homepage: "https://www.edrdg.org/jmdict/j_jmdict.html",
    note: "Япон–Англи толь. JLPT-д хамрагдаагүй ч өндөр давтамжтай үгсийг «өргөтгөсөн сан» болгон авахад ашиглана.",
    extra: async (dir) => {
      // .xz-ээс SQLite рүү задална (нэг удаа).
      const db = path.join(dir, "jamdict.db");
      const xz = path.join(dir, "jamdict_data", "jamdict.db.xz");
      if (await exists(db)) return;
      if (!(await exists(xz))) throw new Error(`jamdict.db.xz олдсонгүй: ${path.relative(ROOT, xz)}`);
      console.log("      jamdict.db.xz → jamdict.db задалж байна…");
      const { stdout } = await runPython([
        "-c",
        `import lzma,shutil\nwith lzma.open(${JSON.stringify(xz)}) as f, open(${JSON.stringify(db)},'wb') as o:\n    shutil.copyfileobj(f,o,1<<20)\n`,
      ]);
      if (stdout) process.stdout.write(stdout);
    },
  },
];

const exists = async (p) => !!(await stat(p).catch(() => null));

async function runPython(args) {
  const env = { ...process.env, PYTHONIOENCODING: "utf-8" };
  let lastError;
  for (const command of ["python3", "python"]) {
    try {
      return await run(command, args, { env, maxBuffer: 16 * 1024 * 1024 });
    } catch (error) {
      if (error.code === "ENOENT") {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw new Error(`Python олдсонгүй (python3/python). ${lastError?.message ?? ""}`);
}

async function sha256(file) {
  const { createReadStream } = await import("node:fs");
  const h = createHash("sha256");
  await pipeline(createReadStream(file), h);
  return h.digest("hex");
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  if (!res.body) throw new Error(`${url} → хоосон хариу`);
  const tmp = `${dest}.part`;
  await pipeline(res.body, createWriteStream(tmp));
  await rename(tmp, dest);
}

/** tar.gz-г задлаад нэг дээд хавтсыг товчилно. */
async function extract(archive, dir) {
  const archiveName = path.basename(archive);
  const stagingName = `${path.basename(dir)}.staging`;
  const staging = path.join(CACHE, stagingName);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  // Relative archive/-C names + cwd: Windows tar-ийн C: path-ыг remote host
  // гэж унших асуудлыг зайлсхийж, Linux/macOS дээр ч ижил ажиллана.
  await run("tar", ["-xzf", archiveName, "-C", stagingName], { cwd: CACHE });
  const entries = await readdir(staging);
  if (!entries.length) throw new Error(`${archiveName}: хоосон archive`);
  const top = path.join(staging, entries[0]);
  await rm(dir, { recursive: true, force: true });
  // Windows дээр staging → final rename EPERM өгдөг; recursive copy нь
  // ижил үр дүнг өгч, файлын бүрэн байдлыг хадгална.
  await cp(top, dir, { recursive: true, force: true });
  await rm(staging, { recursive: true, force: true });
}

function assertJsonArray(value, label, { min = 1 } = {}) {
  if (!Array.isArray(value) || value.length < min) {
    throw new Error(`${label}: массив биш эсвэл хэт цөөн (${Array.isArray(value) ? value.length : "массив биш"})`);
  }
}

async function exportCandidates(force) {
  const out = path.join(CACHE, "jamdict-data", "candidates.json");
  if (!force && (await exists(out))) {
    try {
      const existing = JSON.parse(await readFile(out, "utf8"));
      assertJsonArray(existing, "candidates.json");
      console.log(`✓ JMdict candidates — кэшэд бэлэн (${existing.length.toLocaleString()})`);
      return;
    } catch {
      console.log("  candidates.json гэмтсэн — дахин экспортолно…");
    }
  }

  console.log("→ JMdict candidates экспортолж байна…");
  const { stdout, stderr } = await runPython([path.join(ROOT, "scripts", "lib", "jmdict_export.py")]);
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
  const candidates = JSON.parse(await readFile(out, "utf8"));
  assertJsonArray(candidates, "candidates.json");
  for (const [index, candidate] of candidates.entries()) {
    if (!candidate || typeof candidate.w !== "string" || typeof candidate.r !== "string") {
      throw new Error(`candidates[${index}]: w/r буруу`);
    }
    if (!Array.isArray(candidate.en) || candidate.en.length === 0) {
      throw new Error(`candidates[${index}]: en хоосон`);
    }
  }
  console.log(`  candidates: ${candidates.length.toLocaleString()}`);
}

async function validateFetchedSources() {
  const levels = ["n5", "n4", "n3", "n2", "n1"];
  const required = [
    "openjlpt/data/json/meta.json",
    ...levels.flatMap((lv) => [
      `openjlpt/data/json/vocab/${lv}.json`,
      `openjlpt/data/json/kanji/${lv}.json`,
      `openjlpt/data/json/grammar/${lv}.json`,
    ]),
    "kanji-data/kanji.json",
    "kanjivg/kanji",
    "jamdict-data/jamdict.db",
    "jamdict-data/candidates.json",
  ];
  for (const relative of required) {
    if (!(await exists(path.join(CACHE, relative)))) {
      throw new Error(`Fetch дутуу source: ${relative}`);
    }
  }
  for (const lv of levels) {
    for (const kind of ["vocab", "kanji", "grammar"]) {
      const file = path.join(CACHE, "openjlpt", "data", "json", kind, `${lv}.json`);
      const parsed = JSON.parse(await readFile(file, "utf8"));
      assertJsonArray(parsed, `OpenJLPT ${kind}/${lv}.json`);
    }
  }
  const candidates = JSON.parse(await readFile(path.join(CACHE, "jamdict-data", "candidates.json"), "utf8"));
  assertJsonArray(candidates, "candidates.json");
  console.log(`✓ Fetch source бүрэн: ${candidates.length.toLocaleString()} candidates`);
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  let lock = {};
  try {
    lock = JSON.parse(await readFile(LOG, "utf8"));
  } catch {
    lock = {};
  }
  const force = process.argv.includes("--force");

  for (const s of SOURCES) {
    const dir = path.join(CACHE, s.dir);
    const archive = path.join(CACHE, s.archive);
    const ready = (await exists(dir)) && (await exists(path.join(dir, ".ok")));

    if (ready && !force) {
      console.log(`✓ ${s.name} — кэшэд бэлэн`);
    } else {
      console.log(`↓ ${s.name} татаж байна…`);
      if (!(await exists(archive)) || force) await download(s.url, archive);
      const sha = await sha256(archive);
      console.log(`  sha256 ${sha.slice(0, 16)}… (${((await stat(archive)).size / 1e6).toFixed(1)} MB)`);
      await extract(archive, dir);
      await writeFile(path.join(dir, ".ok"), sha);
      lock[s.id] = { ...s, extra: undefined, sha256: sha, retrievedAt: new Date().toISOString() };
    }

    if (typeof s.extra === "function") await s.extra(dir);

    const stamp = (await readFile(path.join(dir, ".ok"), "utf8").catch(() => lock[s.id]?.sha256 ?? ""));
    lock[s.id] = {
      id: s.id,
      name: s.name,
      url: s.url,
      license: s.license,
      homepage: s.homepage,
      note: s.note,
      sha256: stamp,
      retrievedAt: lock[s.id]?.retrievedAt ?? new Date().toISOString(),
    };
  }

  await exportCandidates(force);
  await validateFetchedSources();
  await writeFile(LOG, JSON.stringify(lock, null, 2));
  console.log(`\nЭх сурвалж бүртгэл: .cache/sources/sources.lock.json`);
}

main().catch((e) => {
  console.error("✗ Татахад алдаа:", e.message);
  process.exit(1);
});
