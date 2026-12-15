import { useFavorites } from '../../application/useFavorites';

export function FavoriteButton({ parkingId, name }: { parkingId: string; name: string }) {
  const favorites = useFavorites();
  const selected = favorites.ids.includes(parkingId);
  return <><button type="button" className="btn btn-outline btn-xs" aria-label={`${selected ? 'Quitar de' : 'Guardar en'} favoritos: ${name}`} aria-pressed={selected} onClick={() => favorites.toggle(parkingId)}>{selected ? '♥ En favoritos' : '♡ Guardar favorito'}</button>{favorites.error && <p role="alert">{favorites.error}</p>}</>;
}
