import type { FavoriteRepository } from '../../domain/FavoriteRepository';
import { validParkingId } from '../../../auth/domain/reservationNavigation';

const EMPTY: readonly string[] = Object.freeze([]);
const changed = 'parkingo-favorites-changed';
class LocalFavoriteRepository implements FavoriteRepository {
  private cache = new Map<string, { raw: string | null; ids: readonly string[] }>();
  private key(owner: string): string { return `parkingo-favorites:v1:${owner}`; }

  get(owner: string): readonly string[] {
    try {
      const raw = localStorage.getItem(this.key(owner));
      const cached = this.cache.get(owner);
      if (cached?.raw === raw) return cached.ids;
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const ids = Array.isArray(parsed) ? [...new Set(parsed.filter((id): id is string => typeof id === 'string' && Boolean(validParkingId(id))))] : EMPTY;
      this.cache.set(owner, { raw, ids });
      return ids;
    } catch { return EMPTY; }
  }

  toggle(owner: string, parkingId: string): void {
    if (!validParkingId(parkingId)) return;
    const ids = this.get(owner);
    const next = ids.includes(parkingId) ? ids.filter(id => id !== parkingId) : [...ids, parkingId];
    localStorage.setItem(this.key(owner), JSON.stringify(next));
    window.dispatchEvent(new Event(changed));
  }

  subscribe(listener: () => void): () => void {
    window.addEventListener(changed, listener);
    window.addEventListener('storage', listener);
    return () => { window.removeEventListener(changed, listener); window.removeEventListener('storage', listener); };
  }
}
export const localFavoriteRepository: FavoriteRepository = new LocalFavoriteRepository();
