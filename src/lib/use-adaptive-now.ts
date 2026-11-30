import { useEffect, useState } from "react";

/**
 * Zegar listy poczekalni. Etykieta czasu jest w dniach/godzinach/minutach,
 * więc nie trzeba odświeżać co sekundę. Budzi się przy granicy minuty,
 * w chwili „gotowe” i gdy karta wraca na pierwszy plan.
 */
export function useAdaptiveNow(readyAts: number[]): number {
  const [now, setNow] = useState(() => Date.now());
  const key = readyAts.slice().sort((a, b) => a - b).join(",");

  useEffect(() => {
    let id = 0;
    const clear = () => {
      if (id) window.clearTimeout(id);
      id = 0;
    };
    const schedule = (from: number) => {
      const upcoming = readyAts.filter((t) => t > from);
      if (upcoming.length === 0) return;
      const untilReady = Math.min(...upcoming) - from;
      const untilMinute = 60_000 - (from % 60_000);
      const hidden = typeof document !== "undefined" && document.hidden;
      const delay = hidden
        ? Math.min(untilReady, 60_000)
        : Math.max(400, Math.min(untilReady, untilMinute, 15_000));
      id = window.setTimeout(tick, delay);
    };
    const tick = () => {
      const n = Date.now();
      setNow(n);
      schedule(n);
    };
    const onVis = () => {
      if (!document.hidden) {
        clear();
        tick();
      }
    };
    schedule(Date.now());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clear();
      document.removeEventListener("visibilitychange", onVis);
    };
    // readyAts is represented by key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return now;
}
