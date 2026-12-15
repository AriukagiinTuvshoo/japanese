import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "../utils/cn";
import { href, navigate, useRoute } from "../lib/router";
import { useStore } from "../lib/store";
import { LEVELS, type Level } from "../lib/types";
import { LEVEL_LABEL } from "../lib/text";
import { dueCards } from "../lib/srs";
import { dailyGoalProgress } from "../lib/today";
import { paceOf } from "../lib/plan";
import { ui } from "../lib/i18n";
import { Bar, Button, Chip, Ring } from "./ui";
import { SearchPalette } from "./SearchPalette";
import { AccountModal } from "./AccountModal";
import { StorageNotice } from "./StorageNotice";

type NavGroup = "daily" | "library" | "skills" | "tools";

const NAV_GROUPS: NavGroup[] = ["daily", "library", "skills", "tools"];
const NAV_COLLAPSED_KEY = "nd:nav-collapsed";

/** Хураасан бүлгүүд — зөвхөн энэ төхөөрөмжийн UI төлөв тул doc-т бичихгүй. */
function readNavCollapsed(): NavGroup[] {
  try {
    const raw = localStorage.getItem(NAV_COLLAPSED_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return NAV_GROUPS.filter((g) => list.includes(g));
  } catch {
    return [];
  }
}

interface NavItem {
  id: string;
  to: string;
  k: string;
  label: string;
  group: NavGroup;
  badge?: number;
}

export const MOBILE_TABS: { id: string; to: string; k: string; key: "mobileHome" | "mobileLearn" | "mobilePractice" | "mobileDict" | "mobileMe" }[] = [
  { id: "home", to: "home", k: "家", key: "mobileHome" },
  { id: "vocab", to: "vocab", k: "語", key: "mobileLearn" },
  { id: "quiz", to: "quiz", k: "題", key: "mobilePractice" },
  { id: "dict", to: "dict", k: "辞", key: "mobileDict" },
  { id: "account", to: "account", k: "人", key: "mobileMe" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const route = useRoute();
  const { doc, today, streak, actions } = useStore();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const due = useMemo(() => dueCards(doc.srs).length, [doc.srs]);
  const [collapsed, setCollapsed] = useState<NavGroup[]>(readNavCollapsed);
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const level = (route.query.level as Level | undefined) ?? (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);

  useEffect(() => setMenu(false), [route.hash]);

  /** Drawer хаагдахад фокус нээсэн товч руу буцна; эс бөгөөс фокус `inert`
     болсон цэсэн дотор үлдэж, гар удирдлага «алга болдог». */
  const closeMenu = () => {
    setMenu(false);
    menuButtonRef.current?.focus();
  };

  // Drawer нээгдэхэд фокус дотогш орно. Хаалттай үед `inert` нь ард талын
  // линкүүдийг tab дарааллаас гаргана (өмнө нь далд цэс tab-аар нээгддэг байв).
  // Escape зөвхөн нээлттэй үед л ажиллана — эс бөгөөс хайлтын цонхны Escape-ыг
  // булааж, фокусыг толгойн товч руу шилжүүлнэ.
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nav: NavItem[] = [
    /* Өдөр тутмын төв — нээхэд шууд үйлдэл. */
    { id: "home", to: "home", k: "家", label: t.home, group: "daily" },
    { id: "today", to: "today", k: "今", label: t.todayNav, group: "daily" },
    { id: "review", to: "review", k: "復", label: t.review, group: "daily", badge: due },
    { id: "course", to: "course", k: "課", label: t.courseNav, group: "daily" },
    /* Сурах сан — хамгийн их нээгддэг контент. */
    { id: "vocab", to: `vocab?level=${level}`, k: "語", label: t.vocab, group: "library", badge: due },
    { id: "kanji", to: `kanji?level=${level}`, k: "漢", label: t.kanji, group: "library" },
    { id: "grammar", to: `grammar?level=${level}`, k: "文", label: t.grammar, group: "library" },
    { id: "kana", to: "kana", k: "あ", label: t.kana, group: "library" },
    /* Чадвар ба явц — дасгал, бичих, шалгалт, төлөвлөгөө. */
    { id: "write", to: `write?level=${level}`, k: "筆", label: t.writing, group: "skills" },
    { id: "reading", to: `reading?level=${level}`, k: "読", label: t.reading, group: "skills" },
    { id: "listening", to: `listening?level=${level}`, k: "聴", label: t.listening, group: "skills" },
    { id: "quiz", to: `quiz?level=${level}`, k: "題", label: t.quiz, group: "skills" },
    { id: "mock", to: "mock", k: "試", label: t.mock, group: "skills" },
    { id: "placement", to: "placement", k: "測", label: t.placement, group: "skills" },
    { id: "plan", to: "plan", k: "計", label: t.plan, group: "skills" },
    { id: "progress", to: "progress", k: "統", label: t.progress, group: "skills" },
    /* Хэрэгсэл — ховор хэрэглэгддэг, хураагаад байж болно. */
    { id: "dict", to: "dict", k: "辞", label: t.dictionary, group: "tools" },
    { id: "mistakes", to: "mistakes", k: "誤", label: t.mistakesTitle, group: "tools" },
    { id: "achievements", to: "achievements", k: "賞", label: t.achievements, group: "tools" },
    { id: "book", to: "book", k: "冊", label: t.book, group: "tools" },
    { id: "about", to: "about", k: "元", label: t.aboutTitle, group: "tools" },
    { id: "admin", to: "admin", k: "管", label: t.admin, group: "tools" },
  ];

  const groupLabel: Record<NavGroup, string> = {
    daily: t.groupDaily, library: t.groupLibrary, skills: t.groupSkills, tools: t.groupTools,
  };
  const activeGroup = nav.find((n) => n.id === route.name)?.group;

  const toggleGroup = (g: NavGroup) => {
    setCollapsed((prev) => {
      const next = prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g];
      try { localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };

  /* Одоогийн хуудасны бүлэг автоматаар нээгдэнэ — хураасан цэс дотроос
     «хаана байгаагаа» алдахгүйн тулд. Хадгалагдахгүй: refresh-ийн дараа
     хэрэглэгчийн өөрийн сонголт хэвээр үлдэнэ. */
  useEffect(() => {
    if (!activeGroup) return;
    setCollapsed((prev) => (prev.includes(activeGroup) ? prev.filter((g) => g !== activeGroup) : prev));
  }, [activeGroup]);
  /* Home-той ижил тооцоо — хоёр газарт өөр хувь гарахгүй. */
  const goal = dailyGoalProgress(today, doc.profile.dailyGoal);
  const pace = paceOf(doc.profile.dailyGoal);
  const paceLabel = { light: t.paceLight, steady: t.paceSteady, intense: t.paceIntense }[pace.id];

  const SideNav = (
    <nav aria-label={t.menu} className="flex flex-col gap-2.5">
      {NAV_GROUPS.map((g, gi) => {
        const items = nav.filter((n) => n.group === g);
        if (!items.length) return null;
        const open = !collapsed.includes(g);
        return (
          <div key={g} className={cn("min-w-0", gi > 0 && "border-t border-white/[0.07] pt-2.5")}>
            <button
              type="button"
              onClick={() => toggleGroup(g)}
              aria-expanded={open}
              className="mb-1 flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left transition-colors hover:bg-white/[0.05]"
            >
              {/* Бүлгийн шошго нь харанхуй дэвсгэр дээр AA хангахын тулд washi-400. */}
              <span className="flex-1 truncate font-mono text-caption font-semibold uppercase tracking-[0.14em] text-washi-400">{groupLabel[g]}</span>
              <span aria-hidden className="shrink-0 text-caption text-washi-500">{open ? "▾" : "▸"}</span>
            </button>
            {open && (
              <ul className="space-y-1">
                {items.map((n) => {
                  const on = route.name === n.id;
                  return (
                    <li key={n.id}>
                      <a
                        href={href(n.to)}
                        aria-current={on ? "page" : undefined}
                        title={n.label}
                        className={cn(
                          "group relative flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all duration-200",
                          on ? "bg-washi-50 text-sumi-900" : "text-washi-300 hover:bg-white/[0.06] hover:text-washi-50",
                        )}
                      >
                        <span className={cn(
                          "grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mincho text-reading font-bold transition-colors",
                          on ? "bg-shu-500 text-washi-50" : "bg-white/[0.06] text-washi-200 group-hover:bg-white/10",
                        )}>
                          {n.k}
                        </span>
                                                  <span className="flex-1 truncate text-body-sm font-semibold tracking-tight">{n.label}</span>
                        {!!n.badge && (
                          <span className={cn("rounded-full px-1.5 py-0.5 font-mono text-caption font-bold tabnum", on ? "bg-shu-500 text-white" : "bg-white/10 text-washi-200")}>
                            {n.badge}
                          </span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  /* Доод хэсэг — профайл ба тохиргоо нь бусад цэсээс тусдаа, нэг товчоор. */
  const ProfileLink = (
    <div className="border-t border-white/[0.08] pt-3">
      <button
        type="button"
        onClick={() => setAccountOpen(true)}
        title={`${doc.profile.name || t.myProfile} · ${t.settings}`}
        className="group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] font-mincho text-reading text-washi-300 transition-colors group-hover:bg-white/10 group-hover:text-washi-50">
          {(doc.profile.name.trim() || t.defaultProfileName).slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-small font-bold text-washi-100 transition-colors group-hover:text-washi-50">
            {doc.profile.name || t.guest}
          </span>
          <span className="mt-0.5 block truncate text-caption text-washi-400 transition-colors group-hover:text-washi-300">{t.profileNav}</span>
        </span>
        <span aria-hidden className="shrink-0 text-small text-washi-500 transition-transform group-hover:translate-x-0.5 group-hover:text-washi-300">›</span>
      </button>
    </div>
  );

  const Brand = (
    <a href={href("home")} title={t.appTitle} className="flex items-center gap-3">
      <span className="hanko grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-shu-500 text-lead font-black text-washi-50">道</span>
      <span className="leading-none">
        <span className="block text-reading font-extrabold tracking-tight text-washi-50">Nihongo Dōjō</span>
        <span className="mt-1.5 block text-caption font-medium tracking-[0.08em] text-washi-400">{t.appSubtitle}</span>
      </span>
    </a>
  );

  /* `onDark` — голчлон цайвар дэвсгэрт зориулсан эдгээр удирдлагыг харанхуй
     drawer дээр ч уншигдахуйц болгоно (өмнө нь идэвхгүй товч 2.5:1 байв). */
  const languageSwitcher = (onDark = false) => (
    <div
      className={cn(
        "flex items-center rounded-xl border p-1",
        onDark ? "border-white/10 bg-white/[0.06]" : "border-sumi-900/10 bg-white/70",
      )}
      aria-label={t.language}
    >
      {(["mn", "en"] as const).map((lang) => (
        <button key={lang} onClick={() => actions.patchProfile({ language: lang })}
          aria-pressed={language === lang}
          className={cn("h-7 rounded-lg px-2.5 font-mono text-caption font-extrabold transition",
            language === lang
              ? "bg-shu-500 text-white"
              : onDark ? "text-washi-300 hover:text-washi-50" : "text-sumi-500 hover:text-sumi-900")}>
          {lang.toUpperCase()}
        </button>
      ))}
    </div>
  );

  const levelSwitcher = (onDark = false) => (
    <div className={cn("flex items-center gap-1 rounded-xl p-1", onDark ? "bg-white/[0.06]" : "bg-sumi-900/5")}>
      {LEVELS.map((l) => (
        <button
          key={l}
          onClick={() => {
            actions.patchProfile({ current: l });
            const base = ["today", "course", "vocab", "kanji", "grammar", "reading", "listening", "quiz", "write", "mock"].includes(route.name) ? route.name : "vocab";
            navigate(`${base}?level=${l}`, { keepScroll: true });
          }}
          title={`${l} — ${LEVEL_LABEL[language][l]}`}
          aria-pressed={level === l}
          className={cn(
            "h-7 rounded-lg px-2 font-mono text-caption font-extrabold transition",
            /* Идэвхтэй түвшин нь route.query-д байхгүй ч (профайлаас ирсэн) тод харагдана. */
            level === l
              ? onDark
                ? "bg-washi-50 text-sumi-900 shadow-card ring-2 ring-shu-500"
                : "bg-sumi-900 text-washi-50 shadow-card ring-2 ring-shu-500"
              : onDark ? "text-washi-300 hover:text-washi-50" : "text-sumi-600 hover:text-sumi-900",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );

  return (
    <div className="washi app-min-h">
      {/* ── Desktop sidebar ── */}
      <aside className="print-hide fixed inset-y-0 left-0 z-40 hidden w-[284px] flex-col overflow-hidden bg-sumi-900 px-4 pb-4 pt-6 lg:flex">
        <div className="seigaiha pointer-events-none absolute inset-x-0 bottom-0 h-48 text-white/[0.035]" />
        <div className="relative shrink-0 px-2">{Brand}</div>

        <div className="relative mx-1 mt-6 flex shrink-0 items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-3">
          <Ring value={goal.pct} size={46} stroke={5} tone="shu" track="rgba(255,255,255,0.08)">
            {/* Home-ийн цагирагтай ижил тоо — зорилго биелэхэд 100%, 99% биш. */}
            <span className="font-mono text-caption font-bold text-washi-50 tabnum">{Math.round(goal.pct * 100)}%</span>
          </Ring>
          <div className="min-w-0 flex-1">
            <p className="truncate text-caption font-bold text-washi-100 tabnum">{t.today} {goal.minutes}/{goal.goal} {t.minutes}</p>
            {/* Цуваа/XP нь зөвхөн дээд бар дээр — энд өдрийн хэмжээг л харуулна
                (утас дээр давхардаж «2 өдөр · 45 оноо» харагддаг байв). */}
            <p className="mt-1 truncate text-caption text-washi-400 tabnum">{paceLabel} · {goal.goal} {t.minutes}</p>
          </div>
        </div>

        <div className="no-scrollbar relative mt-5 min-h-0 flex-1 overflow-y-auto pb-1">
          {SideNav}
          {/* Доош үргэлжлэх цэсийн ирмэг — скролл байгааг мэдэгдэнэ. */}
          <div className="pointer-events-none sticky bottom-0 -mt-8 h-8 bg-gradient-to-t from-sumi-900 to-transparent" />
        </div>

        <div className="relative mt-3 shrink-0">{ProfileLink}</div>
      </aside>

      {/* ── Mobile top bar ── */}
      <header className="print-hide sticky top-0 z-40 border-b border-sumi-900/10 bg-sumi-900 pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex h-16 items-center gap-3 px-4">
          {Brand}
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setSearch(true)} aria-label={t.searchTitle} className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-washi-50">🔎</button>
            <button ref={menuButtonRef} onClick={() => setMenu(true)} aria-label={t.menu} className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-washi-50">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
            </button>
          </div>
        </div>
      </header>

      {/* ── Mobile drawer ── */}
      <div
        ref={menuRef}
        inert={!menu}
        role="dialog"
        aria-modal={menu}
        aria-label={t.menu}
        aria-hidden={!menu}
        className={cn("print-hide fixed inset-0 z-50 lg:hidden", menu ? "pointer-events-auto" : "pointer-events-none")}
      >
        <div
          onClick={closeMenu}
          className={cn("absolute inset-0 bg-sumi-950/50 backdrop-blur-sm transition-opacity duration-300", menu ? "opacity-100" : "opacity-0")}
        />
        <div className={cn(
          "absolute inset-y-0 left-0 w-[86%] max-w-[330px] overflow-y-auto bg-sumi-900 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] transition-transform duration-300",
          menu ? "translate-x-0" : "-translate-x-full",
        )}>
          <div className="mb-5 flex items-center justify-between px-2">
            {Brand}
            <button onClick={closeMenu} className="grid h-11 w-11 place-items-center rounded-lg bg-white/10 text-washi-50" aria-label={t.close}>✕</button>
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-3 px-2">{levelSwitcher(true)}{languageSwitcher(true)}</div>
          {SideNav}
          <div className="mt-5">{ProfileLink}</div>
        </div>
      </div>

      {/* ── Desktop top bar ── */}
      <div className="print-hide sticky top-0 z-30 hidden border-b border-sumi-900/8 bg-washi-100/85 backdrop-blur-lg lg:block lg:pl-[284px]">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 px-6 2xl:max-w-[1320px]">
          <button
            onClick={() => setSearch(true)}
            className="flex h-10 flex-1 max-w-md items-center gap-2.5 rounded-xl border border-sumi-900/10 bg-white/70 px-3.5 text-left text-small font-semibold text-sumi-400 transition hover:border-sumi-900/20 hover:bg-white"
          >
            🔎 {t.search}
            <kbd className="ml-auto rounded-md border border-sumi-900/12 bg-white px-1.5 py-0.5 font-mono text-caption font-bold text-sumi-500">⌘K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2">
            {languageSwitcher()}
            {/* Түвшний сонголт нь байнга хэрэгтэй тул зөөврийн дэлгэц (lg)-ээс
                эхлэн харагдана; өмнө нь `xl`-ээс доош нуугдаж, 1024–1279px дээр
                зөвхөн drawer-ээс сольж болдог байв. */}
            {levelSwitcher()}
            {/* Цуваа + XP-ийн цорын ганц газар — нүүр болон sidebar дээр давхцахгүй. */}
            <Chip tone="shu" className="hidden gap-1.5 xl:flex">
              {streak} {t.days} · {doc.xp.toLocaleString()} {t.pointsUnit2}
            </Chip>
            <button
              onClick={() => setAccountOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-sumi-900/10 bg-white/70 py-1.5 pl-1.5 pr-3 transition hover:bg-white"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-sumi-900 font-mincho text-small font-bold text-washi-50">
                {(doc.profile.name.trim() || t.defaultProfileName).slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[120px] truncate text-small font-bold">{doc.profile.name || t.defaultProfileName}</span>
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[1240px] px-6 pb-2 2xl:max-w-[1320px]">
          <Bar value={goal.pct} height={3} tone="shu" />
        </div>
      </div>

      {/* ── Content ── */}
      <a
        href="#main"
        onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}
        className="skip-link"
      >
        {t.skipToContent}
      </a>
      <main id="main" tabIndex={-1} className="lg:pl-[284px] outline-none">
        <div key={route.hash.split("?")[0]} className="mx-auto max-w-[1240px] animate-rise px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-8 lg:pb-16 2xl:max-w-[1320px]">
          <StorageNotice />
          {route.name !== "today" && route.query.from === "today" && (
            <a
              href={href("today")}
              className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-shu-50 px-3 py-1.5 text-caption font-bold text-shu-700 transition hover:bg-shu-100"
            >
              ← {t.todayBackFlow}
            </a>
          )}
          {children}
        </div>
      </main>

      {/* ── Mobile bottom bar ── */}
      <nav className="print-hide fixed inset-x-0 bottom-0 z-40 border-t border-sumi-900/10 bg-washi-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        <div className="grid grid-cols-5">
          {MOBILE_TABS.map((tab) => {
            const on = route.name === tab.id || (tab.id === "vocab" && ["kanji", "grammar", "reading", "listening", "write", "kana"].includes(route.name));
            return (
              <a key={tab.id} href={href(tab.to)} className="relative flex flex-col items-center gap-0.5 py-2.5">
                <span className={cn("relative font-mincho text-subhead font-bold leading-none transition-colors", on ? "text-shu-500" : "text-sumi-500")}>
                  {tab.k}
                  {tab.id === "vocab" && due > 0 && (
                    <span className="absolute -right-2.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-shu-500 px-1 font-mono text-caption font-bold text-white tabnum">{due}</span>
                  )}
                </span>
                <span className={cn("text-caption font-bold", on ? "text-sumi-900" : "text-sumi-500")}>{t[tab.key]}</span>
                {on && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-shu-500" />}
              </a>
            );
          })}
        </div>
      </nav>

      {search && <SearchPalette onClose={() => setSearch(false)} />}
      {accountOpen && <AccountModal onClose={() => setAccountOpen(false)} />}

      {!doc.profile.onboarded && (
        <Onboarding
          onDone={() => actions.patchProfile({ onboarded: true })}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────── */

function Onboarding({ onDone }: { onDone: () => void }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [step, setStep] = useState(0);
  const [name, setName] = useState(doc.profile.name);
  const [goal, setGoal] = useState(doc.profile.dailyGoal);
  const [target, setTarget] = useState<Level>(doc.profile.target);

  const save = (extra: Parameters<typeof actions.patchProfile>[0] = {}) =>
    actions.patchProfile({ name: name.trim(), dailyGoal: goal, target, ...extra });

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-sumi-950/70 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.onboardWelcome}
    >
      <div className="washi surface-float sheet-max-h w-full max-w-lg animate-pop overflow-y-auto">
        <div className="relative overflow-hidden bg-sumi-900 px-7 pb-7 pt-8 text-washi-50">
          <div className="seigaiha pointer-events-none absolute inset-0 text-white/[0.05]" />
          <p className="relative text-caption font-medium tracking-[0.12em] text-washi-400">{t.termWelcome}</p>
          <h2 className="relative mt-2 text-title font-extrabold leading-tight">{t.onboardWelcome}</h2>
          <p className="relative mt-2.5 text-body-sm leading-relaxed text-washi-300">
            {t.onboardIntro}
          </p>
          <div className="relative mt-4 flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className={cn("h-1 flex-1 rounded-full transition", i <= step ? "bg-shu-500" : "bg-white/15")} />
            ))}
          </div>
        </div>

        <div className="space-y-5 px-7 py-6">
          {step === 0 && (
            <label className="block">
              <span className="text-small font-bold text-sumi-700">{t.yourName}</span>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePlaceholder}
                className="mt-1.5 h-12 w-full rounded-xl border border-sumi-900/15 bg-white px-4 text-body font-semibold outline-none transition focus:border-shu-500 focus:ring-4 focus:ring-shu-500/10"
              />
            </label>
          )}

          {step === 1 && (
            <div>
              <p className="text-small font-bold text-sumi-700">{t.targetLevel}</p>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    onClick={() => setTarget(l)}
                    className={cn(
                      "rounded-xl border py-3 text-center transition",
                      target === l ? "border-shu-500 bg-shu-50 text-shu-700" : "border-sumi-900/10 bg-white/70 text-sumi-700 hover:border-sumi-900/25",
                    )}
                  >
                    <span className="block font-mono text-body font-extrabold">{l}</span>
                    <span className="mt-0.5 block text-caption font-bold leading-tight">{LEVEL_LABEL[language][l]}</span>
                  </button>
                ))}
              </div>
              <p className="mt-4 text-small font-bold text-sumi-700">{t.minutesPerDay}</p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {[15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    onClick={() => setGoal(m)}
                    className={cn(
                      "rounded-xl border py-3 text-center transition",
                      goal === m ? "border-shu-500 bg-shu-50 text-shu-700" : "border-sumi-900/10 bg-white/70 text-sumi-700 hover:border-sumi-900/25",
                    )}
                  >
                    <span className="block text-reading font-extrabold tabnum">{m}</span>
                    <span className="text-caption font-bold">{t.minutes}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2.5">
              <p className="text-small leading-relaxed text-sumi-600">{t.startFrom}</p>
              {[
                { id: "kana", k: "あ", title: t.optKanaT, d: t.optKanaD, to: "kana" },
                { id: "placement", k: "測", title: t.optPlaceT, d: t.optPlaceD, to: "placement" },
                { id: "vocab", k: "語", title: t.optVocabT, d: t.optVocabD(target), to: `vocab?level=${target}` },
              ].map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    save({ current: o.id === "kana" ? "zero" : target });
                    onDone();
                    navigate(o.to);
                  }}
                  className="flex w-full items-center gap-3.5 rounded-xl border border-sumi-900/10 bg-white/70 p-4 text-left transition hover:-translate-y-0.5 hover:border-shu-400 hover:bg-white"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sumi-900 font-mincho text-subhead font-bold text-washi-50">{o.k}</span>
                  <span className="min-w-0">
                    <span className="block text-body font-extrabold text-sumi-900">{o.title}</span>
                    <span className="block text-small text-sumi-500">{o.d}</span>
                  </span>
                  <span className="ml-auto text-sumi-300">→</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            {step > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>{t.back}</Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => { save(); onDone(); }}>{t.skip}</Button>
            )}
            {step < 2 && (
              <Button size="md" onClick={() => { save(); setStep(step + 1); }}>
                {t.cont}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
