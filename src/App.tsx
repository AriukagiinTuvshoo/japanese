import { Suspense, lazy, useEffect } from "react";
import Shell from "./components/Shell";
import { StoreProvider } from "./lib/store";
import { href, navigate, titleFor, useRoute } from "./lib/router";
import { routeArg, routeLevel } from "./lib/routes";
import { useStore } from "./lib/store";
import { Spinner } from "./components/ui";
import { ui } from "./lib/i18n";

const Home = lazy(() => import("./pages/Home"));
const Vocabulary = lazy(() => import("./pages/Vocabulary"));
const WordDetail = lazy(() => import("./pages/WordDetail"));
const Review = lazy(() => import("./pages/Review"));
const KanjiList = lazy(() => import("./pages/KanjiList"));
const KanjiDetail = lazy(() => import("./pages/KanjiDetail"));
const Writing = lazy(() => import("./pages/Writing"));
const GrammarList = lazy(() => import("./pages/GrammarList"));
const GrammarDetail = lazy(() => import("./pages/GrammarDetail"));
const ReadingList = lazy(() => import("./pages/ReadingList"));
const ReadingDetail = lazy(() => import("./pages/ReadingDetail"));
const ListeningList = lazy(() => import("./pages/ListeningList"));
const ListeningDetail = lazy(() => import("./pages/ListeningDetail"));
const Quiz = lazy(() => import("./pages/Quiz"));
const MockExam = lazy(() => import("./pages/MockExam"));
const Placement = lazy(() => import("./pages/Placement"));
const Dictionary = lazy(() => import("./pages/Dictionary"));
const Plan = lazy(() => import("./pages/Plan"));
const Today = lazy(() => import("./pages/Today"));
const Progress = lazy(() => import("./pages/Progress"));
const Achievements = lazy(() => import("./pages/Achievements"));
const Account = lazy(() => import("./pages/Account"));
const Kana = lazy(() => import("./pages/Kana"));
const Mistakes = lazy(() => import("./pages/Mistakes"));
const About = lazy(() => import("./pages/About"));
const Admin = lazy(() => import("./pages/Admin"));
const Book = lazy(() => import("./pages/Book"));
const Course = lazy(() => import("./pages/Course"));
// DEV-only хяналтын гадаргуу: production build-д dynamic import бүрэлзэхгүй.
const DevReview = import.meta.env.DEV ? lazy(() => import("./pages/DevReview")) : null;

function Router() {
  const route = useRoute();
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  /* `#/<name>/<arg>` — аргумент нь params[0] (href() ийн гаргадаг хэлбэр).
     Хуучин `%2F` линк дээр нэр нь `reading/read-n2-2` болж ирдэг тул
     render-ийн ӨМНӨ задарна — 404 нь гялсхийхгүй. */
  const legacy = route.name.includes("/") ? route.name.split("/") : null;
  const view = legacy && ["vocab", "kanji", "grammar", "reading", "listening", "write", "admin"].includes(legacy[0])
    ? { ...route, name: legacy[0], params: [...legacy.slice(1), ...route.params] }
    : route;
  const arg = routeArg(view);
  const level = routeLevel(view);

  /* ХУУЧИН линк (`#/reading%2Fread-n2-2`) — `href()` slash-ыг кодолсны улмаас
     route нэр нь `reading/read-n2-2` болж 404 өгдөг байв. Ижил хадгалагдсан
     bookmark/history-г зөв хаяг руу автоматаар шилжүүлнэ. */
    useEffect(() => {
    if (!route.name.includes("/")) return;
    const [head, ...rest] = route.name.split("/");
    if (!["vocab", "kanji", "grammar", "reading", "listening", "write", "admin"].includes(head)) return;
    const qs = new URLSearchParams(route.query).toString();
    navigate(`${head}/${rest.filter(Boolean).join("/")}${qs ? `?${qs}` : ""}`, { replace: true });
  }, [route.hash, route.name, route.query]);

  // Таб, түүх, дэлгэц уншигчид хуудасны нэрийг зөв өгнө; `lang`-ийг UI хэлээр тааруулна.
  useEffect(() => {
    const titles: Record<string, string | undefined> = {
      home: t.home,
      today: t.todayNav,
      course: t.courseNav,
      plan: t.plan,
      progress: t.progress,
      vocab: t.vocab,
      kanji: t.kanji,
      write: t.writing,
      grammar: t.grammar,
      kana: t.kana,
      reading: t.reading,
      listening: t.listening,
      review: t.review,
      quiz: t.quiz,
      mock: t.mock,
      placement: t.placement,
      dict: t.dictionary,
      achievements: t.achievements,
      book: t.book,
      account: t.profileNav,
      mistakes: t.mistakesTitle,
      about: t.aboutTitle,
    };
    const label = titles[route.name];
    document.title = route.name === "home" || !label ? t.appTitle : `${label} · ${t.appTitle}`;
    document.documentElement.lang = language;
  }, [route.name, language]);

  const page = (() => {
    switch (view.name) {
      case "home": return <Home />;
      case "vocab": return arg ? <WordDetail id={arg} /> : <Vocabulary />;
      case "review": return <Review />;
      case "kanji": return arg ? <KanjiDetail char={arg} /> : <KanjiList />;
      case "write": return <Writing char={arg} />;
      case "grammar": return arg ? <GrammarDetail id={arg} level={level} /> : <GrammarList />;
      case "reading": return arg ? <ReadingDetail id={arg} /> : <ReadingList />;
      case "listening": return arg ? <ListeningDetail id={arg} /> : <ListeningList />;
      case "quiz": return <Quiz />;
      case "mock":
      case "exam": return <MockExam />;
      case "placement": return <Placement />;
      case "dict": return <Dictionary q={route.query.q} />;
      case "plan": return <Plan />;
      case "today": return <Today />;
      case "course": return <Course />;
      case "progress": return <Progress />;
      case "achievements": return <Achievements />;
      case "account": return <Account />;
      case "kana": return <Kana />;
      case "mistakes": return <Mistakes />;
      case "about": return <About />;
      case "admin": return <Admin tab={arg ?? "overview"} />;
      case "book": return <Book />;
      case "dev": return DevReview && arg === "review" ? <DevReview /> : <NotFound name={view.name} />;
      default: return <NotFound name={view.name} />;
    }
  })();

  return <Shell><Suspense fallback={<Spinner />}>{page}</Suspense></Shell>;
}

function NotFound({ name }: { name: string }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  /* Хэсгийн сэргээх товч — `#/reading/typo` гэх мэтэд жагсаалт руу буцаана. */
  const section = name.split("/")[0];
  const sectionTitle = titleFor({ name: section, params: [], query: {}, hash: "" }, language).title;
  const knownSection = !!section && sectionTitle !== t.appTitle && section !== "home";
  return (
    <div className="grid place-items-center py-24 text-center">
      <span className="font-mincho text-[4rem] font-bold text-sumi-900/10">無</span>
      <h1 className="mt-3 text-lead font-extrabold">{t.notFound}</h1>
      <p className="mt-1.5 font-mono text-small text-sumi-500">#/{name}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <a href="#/home" className="rounded-xl bg-shu-500 px-5 py-2.5 text-body-sm font-bold text-white">{t.homeLink}</a>
        {knownSection && (
          <a
            href={href(section)}
            className="rounded-xl border border-sumi-900/15 bg-white/70 px-5 py-2.5 text-body-sm font-bold text-sumi-700 transition hover:border-shu-300 hover:text-shu-700"
          >
            ← {sectionTitle}
          </a>
        )}
      </div>
    </div>
  );
}

export default function App() {
  useEffect(() => {
    // Анхны hash хоосон бол нүүр рүү
    if (!window.location.hash) window.location.hash = "#/home";
  }, []);

  return (
    <StoreProvider>
      <Router />
    </StoreProvider>
  );
}
