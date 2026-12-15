import { useMemo, useState } from 'react';
import { useDeviceGeolocation } from '../../../core/services/geocoding/useDeviceGeolocation';
import { filterParkings, hasValidCoordinates, INITIAL_PARKING_FILTERS, type ParkingFilters, type ParkingCoordinates } from '../domain/models/ParkingFilters';
import { useFeaturedParkings } from './useFeaturedParkings';
import { useFavorites } from './useFavorites';

export function useParkingCatalog() {
  const catalog = useFeaturedParkings();
  const favorites = useFavorites();
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [filters, setFilters] = useState<ParkingFilters>(INITIAL_PARKING_FILTERS);
  const [nearRequested, setNearRequested] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const location = useDeviceGeolocation({ autoLocate: false });
  const origin = useMemo<ParkingCoordinates | null>(() => {
    if (!nearRequested || !location.hasGpsPermission || location.isFallback || location.isLocating || !location.coordinates) return null;
    const point = { latitude: location.coordinates.lat, longitude: location.coordinates.lng };
    return hasValidCoordinates(point) ? point : null;
  }, [nearRequested, location.hasGpsPermission, location.isFallback, location.isLocating, location.coordinates]);
  const parkings = useMemo(() => filterParkings(catalog.parkings, filters, origin).filter(parking => !favoritesOnly || favorites.ids.includes(parking.id)), [catalog.parkings, filters, origin, favoritesOnly, favorites.ids]);
  const selectedParking = !catalog.error && !catalog.loading ? parkings.find(parking => parking.id === selectedId) ?? null : null;

  function toggleNearby() {
    if (nearRequested) { setNearRequested(false); return; }
    setNearRequested(true);
    location.refreshLocation();
  }

  return {
    ...catalog, parkings, totalCount: catalog.parkings.length,
    favoritesOnly, setFavoritesOnly,
    filters, setFilters, selectedParking, selectParking: setSelectedId,
    origin, nearRequested, isLocating: location.isLocating, toggleNearby,
    locationError: nearRequested && !location.isLocating && (location.error || location.isFallback)
      ? 'No pudimos obtener tu ubicación. Puedes buscar por nombre o dirección; no se calculan distancias.' : null,
    resetFilters: () => { setFilters(INITIAL_PARKING_FILTERS); setNearRequested(false); setFavoritesOnly(false); },
  };
}

export type ParkingCatalogState = ReturnType<typeof useParkingCatalog>;
