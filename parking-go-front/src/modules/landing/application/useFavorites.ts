import { useState, useSyncExternalStore } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { localFavoriteRepository } from '../infrastructure/repositories/LocalFavoriteRepository';

export function useFavorites() {
  const userId = useAuthStore(state => state.isAuthenticated ? state.user?.id : undefined);
  const owner = userId ? `user:${userId}` : 'guest';
  const [failure, setFailure] = useState<{ owner: string; message: string } | null>(null);
  const ids = useSyncExternalStore(localFavoriteRepository.subscribe, () => localFavoriteRepository.get(owner));
  function toggle(id: string) {
    try { localFavoriteRepository.toggle(owner, id); setFailure(null); }
    catch { setFailure({ owner, message: 'No se pudieron guardar los favoritos en este navegador.' }); }
  }
  return { ids, toggle, error: failure?.owner === owner ? failure.message : null };
}
