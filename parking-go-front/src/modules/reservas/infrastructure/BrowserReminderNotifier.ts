import { showToast } from "../../../core/utils/toastr";
import { reminderMessage } from "../domain/ReservationReminder";
import type {
  ReminderNotifier,
  ReservationReminder,
} from "../domain/ReservationReminder";
function nodes(scopeId: string): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>("[data-reservation-reminder]"),
  ).filter((node) => node.dataset.reminderScope === scopeId);
}
export class BrowserReminderNotifier implements ReminderNotifier {
  notify(scopeId: string, reminders: readonly ReservationReminder[]): void {
    for (const threshold of [30, 10] as const) {
      const group = reminders.filter((item) => item.threshold === threshold);
      if (!group.length) continue;
      const title = `Estadía: aviso de ${threshold} minutos`;
      const message =
        group.length === 1
          ? reminderMessage(group[0])
          : `${group.length} plazas próximas a finalizar. Revisa el panel de recordatorios para consultar cada estadía.`;
      showToast.warning(message, title);
      const node = Array.from(
        document.querySelectorAll<HTMLElement>("#toast-container .toast"),
      ).find(
        (item) =>
          item.dataset.title === title && item.dataset.message === message,
      );
      if (node) {
        node.dataset.reservationReminder = "true";
        node.dataset.reminderScope = scopeId;
        node.dataset.reminderKeys = JSON.stringify(
          group.map((item) => item.key),
        );
      }
    }
  }
  synchronize(scopeId: string, activeKeys: ReadonlySet<string>): void {
    for (const node of nodes(scopeId)) {
      try {
        const keys: unknown = JSON.parse(node.dataset.reminderKeys ?? "[]");
        if (
          !Array.isArray(keys) ||
          !keys.length ||
          !keys.every(
            (key: unknown) => typeof key === "string" && activeKeys.has(key),
          )
        )
          node.remove();
      } catch {
        node.remove();
      }
    }
  }
  clear(scopeId: string): void {
    for (const node of nodes(scopeId)) node.remove();
  }
}
export const browserReminderNotifier = new BrowserReminderNotifier();
