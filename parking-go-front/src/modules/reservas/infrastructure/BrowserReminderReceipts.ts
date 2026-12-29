import type {
  ReminderReceipts,
  ReminderThreshold,
  ReservationReminder,
} from "../domain/ReservationReminder";
interface Receipt {
  identity: string;
  threshold: ReminderThreshold;
  expiresAt: number;
}
const PREFIX = "parkingo-reminder-receipts-v1:";
export class BrowserReminderReceipts implements ReminderReceipts {
  private readonly users = new Map<string, Map<string, Receipt>>();
  private load(userId: string, now: number): Map<string, Receipt> {
    const existing = this.users.get(userId);
    if (existing) return existing;
    const receipts = new Map<string, Receipt>();
    try {
      const raw: unknown = JSON.parse(
        window.sessionStorage.getItem(PREFIX + encodeURIComponent(userId)) ??
          "[]",
      );
      if (Array.isArray(raw))
        for (const value of raw as unknown[]) {
          if (
            !value ||
            typeof value !== "object" ||
            !("identity" in value) ||
            !("threshold" in value) ||
            !("expiresAt" in value)
          )
            continue;
          if (
            typeof value.identity !== "string" ||
            (value.threshold !== 10 && value.threshold !== 30) ||
            typeof value.expiresAt !== "number" ||
            !Number.isFinite(value.expiresAt) ||
            value.expiresAt <= now
          )
            continue;
          receipts.set(value.identity, {
            identity: value.identity,
            threshold: value.threshold,
            expiresAt: value.expiresAt,
          });
        }
    } catch {
      /* Blocked or malformed storage: keep deduplication in memory for this page. */
    }
    this.users.set(userId, receipts);
    return receipts;
  }
  claim(userId: string, reminder: ReservationReminder, now: number): boolean {
    if (!userId || reminder.expiresAt <= now) return false;
    const receipts = this.load(userId, now);
    for (const [key, receipt] of receipts)
      if (receipt.expiresAt <= now) receipts.delete(key);
    const previous = receipts.get(reminder.identity);
    // Once the urgent stage was shown, never replay the earlier 30-minute stage.
    if (previous && previous.threshold <= reminder.threshold) return false;
    receipts.set(reminder.identity, {
      identity: reminder.identity,
      threshold: reminder.threshold,
      expiresAt: reminder.expiresAt,
    });
    try {
      window.sessionStorage.setItem(
        PREFIX + encodeURIComponent(userId),
        JSON.stringify([...receipts.values()]),
      );
    } catch {
      /* Memory fallback remains active. */
    }
    return true;
  }
}
export const browserReminderReceipts = new BrowserReminderReceipts();
