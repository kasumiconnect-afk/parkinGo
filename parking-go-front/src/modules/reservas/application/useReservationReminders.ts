import { useEffect, useMemo, useRef, useState } from "react";
import type { BoletaReserva } from "../../driver/domain/DriverBooking";
import { reservationReminders } from "../domain/ReservationReminder";
import type { ReminderScope } from "../domain/ReservationReminder";
import { browserReminderReceipts } from "../infrastructure/BrowserReminderReceipts";
import { browserReminderNotifier } from "../infrastructure/BrowserReminderNotifier";
interface Source {
  rows: readonly BoletaReserva[];
  ready: boolean;
  updatedAt: number;
  fetching: boolean;
}
export function useReservationReminders(source: Source, scope: ReminderScope) {
  const [clock, setClock] = useState(() => ({
    now: Date.now(),
    visible: document.visibilityState === "visible",
    online: navigator.onLine,
  }));
  const owner = useRef<{ scopeId: string } | null>(null);
  const scopeId = JSON.stringify([
    scope.role,
    scope.userId,
    scope.parkingId ?? "",
  ]);
  useEffect(() => {
    const tick = (): void =>
      setClock({
        now: Date.now(),
        visible: document.visibilityState === "visible",
        online: navigator.onLine,
      });
    const timer = window.setInterval(tick, 5000);
    window.addEventListener("focus", tick);
    window.addEventListener("online", tick);
    window.addEventListener("offline", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      window.removeEventListener("online", tick);
      window.removeEventListener("offline", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const fresh =
    source.ready &&
    source.updatedAt > 0 &&
    clock.now - source.updatedAt <= 45000 &&
    clock.online;
  const reminders = useMemo(
    () => (fresh ? reservationReminders(source.rows, clock.now, scope) : []),
    [fresh, source.rows, clock.now, scope],
  );
  useEffect(() => {
    browserReminderNotifier.synchronize(
      scopeId,
      new Set(reminders.map((item) => item.key)),
    );
    if (!fresh || source.fetching || !clock.visible) return;
    const unseen = reminders.filter((item) =>
      browserReminderReceipts.claim(scope.userId, item, clock.now),
    );
    browserReminderNotifier.notify(scopeId, unseen);
  }, [
    reminders,
    fresh,
    source.fetching,
    scopeId,
    scope.userId,
    clock.now,
    clock.visible,
  ]);
  useEffect(() => {
    const lease = { scopeId };
    owner.current = lease;
    return () =>
      queueMicrotask(() => {
        // StrictMode replays mount effects; only a real unmount or account change removes these toasts.
        if (owner.current === lease || owner.current?.scopeId !== scopeId)
          browserReminderNotifier.clear(scopeId);
      });
  }, [scopeId]);
  return { reminders, stale: source.ready && !fresh };
}
