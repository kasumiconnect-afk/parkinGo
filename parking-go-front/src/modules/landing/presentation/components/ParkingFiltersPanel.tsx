import type { ParkingCatalogState } from '../../application/useParkingCatalog';
import type { ParkingFilters } from '../../domain/models/ParkingFilters';

export function ParkingFiltersPanel({ catalog, context }: { catalog: ParkingCatalogState; context: 'lista' | 'mapa' }) {
  const { filters, setFilters } = catalog;
  const change = (patch: Partial<ParkingFilters>) => setFilters(previous => ({ ...previous, ...patch }));
  return <div className="public-parking-filters" role="group" aria-label={`Filtros de ${context}`}>
    <label>Buscar parqueo
      <input type="search" aria-label={`Buscar parqueo en ${context}`} placeholder="Nombre o dirección" value={filters.search} onChange={event => change({ search: event.target.value })} />
    </label>
    <label>Modalidad
      <select aria-label={`Modalidad en ${context}`} value={filters.mode} onChange={event => {
        const mode = event.target.value;
        if (mode === 'all' || mode === 'HORA' || mode === 'DIA' || mode === 'MES') change({ mode });
      }}>
        <option value="all">Todas las modalidades</option><option value="HORA">Por hora</option><option value="DIA">Por día</option><option value="MES">Mensual</option>
      </select>
    </label>
    <label className="public-parking-check"><input type="checkbox" checked={filters.availableOnly} onChange={event => change({ availableOnly: event.target.checked })} /> Solo con plazas libres</label>
    <label className="public-parking-check"><input aria-label={`Solo favoritos en ${context}`} type="checkbox" checked={catalog.favoritesOnly} onChange={event => catalog.setFavoritesOnly(event.target.checked)} /> Solo favoritos</label>
    <button className="btn btn-outline btn-xs" aria-pressed={catalog.nearRequested} disabled={catalog.isLocating} onClick={catalog.toggleNearby}>
      {catalog.isLocating ? 'Buscando ubicación…' : catalog.nearRequested ? 'Desactivar cercanía' : 'Cerca de mí'}
    </button>
    <button className="btn btn-outline btn-xs" onClick={catalog.resetFilters}>Limpiar filtros</button>
    {catalog.origin && <p className="public-parking-filter-note" role="status">Ordenados por cercanía. Distancia aproximada en línea recta, no por calles.</p>}
    {catalog.locationError && <p className="public-parking-filter-note" role="alert">{catalog.locationError}</p>}
  </div>;
}
