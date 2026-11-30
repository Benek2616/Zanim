import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAdaptiveNow } from "@/lib/use-adaptive-now";
import { ItemCard } from "@/components/item-card";
import { PauseBars } from "@/components/pause-bars";
import { Button } from "@/components/ui/button";
import { PushPrompt } from "@/components/push-prompt";
import { notifyReady, setAppBadge } from "@/lib/notify";
import { usePush } from "@/lib/push/client";
import { isPlusActive, useZanim } from "@/lib/store";
import {
  formatZl,
  skipStreakDays,
  SUGGESTIONS,
  weekSkippedSum,
  type SkipReasonId,
} from "@/lib/zanim";

export const Route = createFileRoute("/")({ component: Home });

type Filter = "all" | "ready" | "waiting";

const TIPS = [
  {
    tag: "Psychologia",
    title: "Impuls lubi pośpiech",
    body: "48 godzin przerywa automat. Część chęci gaśnie sama — to nie słabość, to biologia.",
  },
  {
    tag: "Cel",
    title: "Ustaw cel oszczędności",
    body: "Więcej → Profil. Każde odpuszczenie przybliża Cię do kwoty, nie tylko do „lepszego jutra”.",
  },
  {
    tag: "Passa",
    title: "Dni z odpuszczeniem",
    body: "Buduj passę: dzień, w którym coś odpuścisz, liczy się do serii.",
  },
  {
    tag: "Na telefon",
    title: "Zainstaluj na ekranie",
    body: "Więcej → Menu → Na telefon. Działa jak aplikacja, także offline.",
  },
];

function Home() {
  const items = useZanim((s) => s.items);
  const profile = useZanim((s) => s.profile);
  const entitlements = useZanim((s) => s.entitlements);
  const decide = useZanim((s) => s.decide);
  const extend = useZanim((s) => s.extend);
  const remove = useZanim((s) => s.remove);
  const refreshTrackedPrices = useZanim((s) => s.refreshTrackedPrices);
  // Deep link z powiadomienia: /?item=<id> albo /?filter=ready
  const [filter, setFilter] = useState<Filter>(() => {
    if (typeof window === "undefined") return "all";
    const f = new URLSearchParams(window.location.search).get("filter");
    return f === "ready" || f === "waiting" ? f : "all";
  });
  const [tipIndex, setTipIndex] = useState(0);
  const pushEnabled = usePush((s) => s.enabled && s.serverOk);
  const [highlightId, setHighlightId] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("item"),
  );

  useEffect(() => {
    const itemId = new URLSearchParams(window.location.search).get("item");
    if (!itemId) return;
    const t1 = window.setTimeout(() => {
      document.getElementById(`item-${itemId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);
    const t2 = window.setTimeout(() => setHighlightId(null), 4000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = () =>
      window.setInterval(() => {
        if (document.hidden) return;
        setTipIndex((i) => (i + 1) % TIPS.length);
      }, 6000);
    let id = start();
    const onVis = () => {
      window.clearInterval(id);
      if (!document.hidden) id = start();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    const key = "zanim.prices-refreshed";
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* ignore */
    }
    void refreshTrackedPrices();
  }, [refreshTrackedPrices]);

  const waitingReadyAts = useMemo(
    () => items.filter((i) => i.status === "waiting").map((i) => new Date(i.readyAt).getTime()),
    [items],
  );
  const now = useAdaptiveNow(waitingReadyAts);

  const waiting = useMemo(() => items.filter((i) => i.status === "waiting"), [items]);
  const skippedSum = useMemo(
    () => items.filter((i) => i.status === "skipped").reduce((s, i) => s + i.amountGrosze, 0),
    [items],
  );
  const ready = useMemo(
    () => waiting.filter((i) => now >= new Date(i.readyAt).getTime()),
    [waiting, now],
  );
  const stillWaiting = useMemo(
    () => waiting.filter((i) => now < new Date(i.readyAt).getTime()),
    [waiting, now],
  );
  const plus = isPlusActive(entitlements);
  const streak = useMemo(() => skipStreakDays(items), [items]);
  const thisWeek = useMemo(() => weekSkippedSum(items, 0), [items]);
  const lastWeek = useMemo(() => weekSkippedSum(items, 1), [items]);
  const goal = profile.savingsGoalGrosze;
  const goalPct =
    goal && goal > 0 ? Math.min(100, Math.round((skippedSum / goal) * 100)) : null;
  const remaining = goal ? Math.max(0, goal - skippedSum) : null;

  const visible = useMemo(() => {
    if (filter === "ready") return ready;
    if (filter === "waiting") return stillWaiting;
    return waiting;
  }, [filter, ready, stillWaiting, waiting]);

  useEffect(() => {
    setAppBadge(ready.length);
    // Gdy działają powiadomienia push z serwera, nie dublujemy lokalnych.
    if (pushEnabled) return;
    notifyReady(
      ready.map((item) => ({
        id: item.id,
        title: item.title,
        amountLabel: formatZl(item.amountGrosze),
      })),
    );
  }, [ready, pushEnabled]);

  const tip = TIPS[tipIndex];

  function onSkip(id: string, reason?: SkipReasonId) {
    decide(id, "skipped", reason);
  }

  return (
    <div className="pb-4">
      <div className="rise-in">
        <p className="text-2xs font-semibold uppercase tracking-mark text-subtle">Poczekalnia</p>
        <h1 className="mt-1 font-serif text-[1.85rem] font-medium leading-tight tracking-tight">
          Rzeczy, które mogą poczekać
        </h1>
      </div>

      {plus ? (
        <p className="mt-3 text-sm text-muted">
          Przy każdej rzeczy możesz otworzyć analizę AI: pytania o potrzebę i propozycje alternatyw.
        </p>
      ) : (
        <p className="mt-3 text-center text-xs text-subtle">
          Plus z analizą AI — za darmo po założeniu konta.{" "}
          <Link to="/cennik" className="font-medium text-fg underline-offset-2 hover:underline">
            Zobacz plan
          </Link>
        </p>
      )}

      <div className="rise-in-2 mt-4 overflow-hidden rounded-2xl border border-line/60 bg-fg px-4 py-4 text-accent-fg shadow-soft">
        <div aria-live="polite">
          <p className="text-2xs font-semibold uppercase tracking-mark text-accent-fg/60">{tip.tag}</p>
          <p className="mt-1 font-serif text-lg font-medium">{tip.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-accent-fg/75">{tip.body}</p>
        </div>
        <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Wskazówki">
          {TIPS.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === tipIndex}
              aria-label={`Wskazówka ${i + 1} z ${TIPS.length}`}
              onClick={() => setTipIndex(i)}
              className="flex h-8 flex-1 items-center"
            >
              <span
                className={`block h-1.5 w-full rounded-full transition-colors ${
                  i === tipIndex ? "bg-accent-fg" : "bg-accent-fg/25"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line/60 bg-surface p-4 shadow-card">
        <p className="text-2xs font-semibold uppercase tracking-mark text-subtle">Ten tydzień</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div>
            <p className="font-serif text-2xl font-medium text-saved">{formatZl(thisWeek)}</p>
            <p className="mt-0.5 text-xs text-muted">odpuszczone</p>
          </div>
          <p className="text-right text-xs text-muted">
            Poprzedni tydzień
            <br />
            <span className="text-sm font-medium text-fg">{formatZl(lastWeek)}</span>
          </p>
        </div>
      </div>

      <div className="rise-in-3 mt-4 grid grid-cols-3 gap-2.5">
        <Stat label="W poczekalni" value={String(waiting.length)} />
        <Stat label="Odpuszczone" value={formatZl(skippedSum)} saved />
        <Stat
          label={streak > 0 ? "Passa" : "Plan"}
          value={streak > 0 ? `${streak} d.` : plus ? "Plus" : "Darmowy"}
        />
      </div>

      {goalPct != null && goal && remaining != null ? (
        <div className="mt-4 rounded-2xl border border-line/60 bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">Cel oszczędności</span>
            <span className="text-muted">
              {formatZl(skippedSum)} / {formatZl(goal)}
            </span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-elevated"
            role="progressbar"
            aria-label="Postęp celu oszczędności"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={goalPct}
          >
            <div
              className="h-full rounded-full bg-saved transition-[width] duration-500"
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            {goalPct >= 100
              ? "Cel osiągnięty — pięknie."
              : `Zostało ${formatZl(remaining)}`}
          </p>
        </div>
      ) : null}

      {ready.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-saved/30 bg-saved/10 px-4 py-3.5">
          <p className="text-sm font-semibold text-saved">
            {ready.length === 1
              ? "1 rzecz czeka na werdykt"
              : `${ready.length} rzeczy czekają na werdykt`}
          </p>
          <p className="mt-0.5 text-xs text-muted">Czas minął — kupujesz albo odpuszczasz.</p>
        </div>
      ) : null}

      <PushPrompt itemsCount={items.length} />

      {waiting.length > 0 ? (
        <div className="mt-5 flex gap-1.5 rounded-xl bg-elevated/70 p-1" role="tablist" aria-label="Filtr poczekalni">
          {(
            [
              { id: "all", label: "Wszystkie", n: waiting.length },
              { id: "ready", label: "Gotowe", n: ready.length },
              { id: "waiting", label: "Czekają", n: stillWaiting.length },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cnTab(filter === tab.id)}
            >
              {tab.label}
              <span className="ml-1 opacity-60">{tab.n}</span>
            </button>
          ))}
        </div>
      ) : null}

      {waiting.length === 0 ? (
        <div className="mt-8">
          <div className="flex flex-col items-center text-center">
            <div className="float-soft text-fg">
              <PauseBars />
            </div>
            <p className="mt-6 font-serif text-2xl font-medium">Pusto i spokojnie</p>
            <p className="mt-2 max-w-[17rem] text-sm leading-relaxed text-muted">
              Dodaj rzecz z listy poniżej albo wpisz własną. Odczekaj 48 godzin.
            </p>
          </div>

          <p className="mt-8 text-2xs font-semibold uppercase tracking-mark text-subtle">
            Szybki start — przykłady
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {SUGGESTIONS.slice(0, 6).map((s) => (
              <li key={s.title}>
                <Link
                  to="/nowe"
                  search={{ title: s.title, amount: String(s.amountZl), category: s.category }}
                  className="block rounded-2xl border border-line/70 bg-surface px-3 py-3 text-left shadow-card transition active:scale-[0.98]"
                >
                  <p className="truncate text-sm font-medium">{s.title}</p>
                  <p className="mt-0.5 text-xs text-muted">{s.amountZl} zł</p>
                </Link>
              </li>
            ))}
          </ul>

          <Link
            to="/nowe"
            className="mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-fg text-sm font-semibold text-accent-fg shadow-soft"
          >
            Dodaj własną rzecz
          </Link>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((item, i) => (
            <li
              key={item.id}
              id={`item-${item.id}`}
              data-highlight={highlightId === item.id ? "true" : undefined}
              className={`rise-in rounded-2xl transition-shadow duration-500 ${
                highlightId === item.id ? "ring-2 ring-saved ring-offset-2 ring-offset-bg" : ""
              }`}
              style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
            >
              <ItemCard
                item={item}
                now={now}
                profile={profile}
                history={items}
                onBuy={() => decide(item.id, "bought")}
                onSkip={(reason) => onSkip(item.id, reason)}
                onExtend={() => extend(item.id)}
                onRemove={() => remove(item.id)}
                showAnalysis={plus}
              />
            </li>
          ))}
          {visible.length === 0 ? (
            <li className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Brak rzeczy w tej zakładce.
            </li>
          ) : null}
        </ul>
      )}
    </div>
  );
}

function cnTab(active: boolean) {
  return [
    "flex-1 min-h-11 rounded-lg py-2 text-center text-xs font-semibold transition-colors",
    active ? "bg-surface text-fg shadow-card" : "text-muted",
  ].join(" ");
}

function Stat({ label, value, saved }: { label: string; value: string; saved?: boolean }) {
  return (
    <div className="rounded-2xl border border-line/50 bg-surface/90 px-3 py-3.5 shadow-card">
      <p className="text-2xs font-semibold uppercase tracking-mark text-subtle">{label}</p>
      <p className={`mt-1.5 font-serif text-lg font-medium ${saved ? "text-saved" : ""}`}>{value}</p>
    </div>
  );
}
