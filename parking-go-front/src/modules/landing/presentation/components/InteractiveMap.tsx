import { LEAFLET_MAP_OPTIONS } from '../../../../core/utils/leafletOptions';
import { Link } from 'react-router';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { ParkingCatalogState } from '../../application/useParkingCatalog';
import type { Parking } from '../../domain/models/Parking';
import { hasValidCoordinates, parkingDistanceKm, type ParkingCoordinates } from '../../domain/models/ParkingFilters';
import { ParkingFiltersPanel } from './ParkingFiltersPanel';
import { currency, dayLabels, formatDistance, rateLabels } from './parkingPresentation';

const availableIcon = L.divIcon({ className: 'public-map-marker', html: '<span aria-hidden="true">P</span>', iconSize: [36, 36], iconAnchor: [18, 18] });
const fullIcon = L.divIcon({ className: 'public-map-marker public-map-marker-full', html: '<span aria-hidden="true">P</span>', iconSize: [36, 36], iconAnchor: [18, 18] });

function MapViewport({ parkings, selected, origin }: { parkings: Parking[]; selected: Parking | null; origin: ParkingCoordinates | null }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (selected) { map.setView([selected.latitude, selected.longitude], 16, { animate: false }); return; }
    const points: L.LatLngTuple[] = parkings.map(parking => [parking.latitude, parking.longitude]);
    if (origin) points.push([origin.latitude, origin.longitude]);
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15, animate: false });
  }, [map, parkings, selected, origin]);
  useEffect(() => {
    const resize = () => map.invalidateSize();
    const observer = new ResizeObserver(resize);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export function InteractiveMap({ catalog }: { catalog: ParkingCatalogState }) {
  const { loading, error, origin, selectedParking, selectParking } = catalog;
  const mappable = useMemo(() => catalog.parkings.filter(hasValidCoordinates), [catalog.parkings]);
  const selected = selectedParking && hasValidCoordinates(selectedParking) ? selectedParking : null;
  const [tileError, setTileError] = useState(false);
  const tileEvents = useMemo(() => ({ tileerror: () => setTileError(true) }), []);
  return <section className="section map-section" id="mapa-envivo" aria-label="Mapa de parqueos" aria-busy={loading}>
    <div className="container">
      <div className="section-header text-center reveal-up reveal-visible">
        <span className="section-subtitle">UBICACIONES REGISTRADAS</span>
        <h2 className="section-title">Encuentra tu parqueo en el mapa</h2>
        <p className="section-description">Los mismos parqueos y filtros del catálogo. La disponibilidad se actualiza periódicamente y puede cambiar.</p>
      </div>
      <ParkingFiltersPanel catalog={catalog} context="mapa" />
      {loading ? <div className="public-catalog-message" role="status">Cargando mapa de parqueos…</div>
        : error ? <div className="public-catalog-message" role="alert"><p>No pudimos cargar los parqueos del mapa.</p><button className="btn btn-primary btn-xs" onClick={() => { void catalog.refetch(); }}>Reintentar mapa</button></div>
        : <>
          <p className="public-parking-note" aria-live="polite">{mappable.length} parqueos con ubicación válida en el mapa.</p>
          {mappable.length !== catalog.parkings.length && <p role="status">Algunos parqueos no tienen una ubicación válida. Puedes consultarlos en las tarjetas.</p>}
          {mappable.length === 0 ? <div className="public-catalog-message" role="status">No hay parqueos con ubicación válida que coincidan con los filtros. Ajusta la búsqueda o revisa la vista de lista.</div>
            : <div className="public-parking-map-layout">
              <div>
                {tileError && <p role="alert" className="public-parking-note">No se pudo cargar parte del mapa base. Los parqueos siguen disponibles en el catálogo.</p>}
                <div className="public-parking-map-canvas" role="group" aria-label="Ubicaciones de parqueos">
                  <MapContainer {...LEAFLET_MAP_OPTIONS} center={[mappable[0].latitude, mappable[0].longitude]} zoom={14} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
                    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" eventHandlers={tileEvents} />
                    <MapViewport parkings={mappable} selected={selected} origin={origin} />
                    {mappable.map(parking => <Marker key={parking.id} position={[parking.latitude, parking.longitude]} icon={parking.availableSpaces > 0 ? availableIcon : fullIcon} title={parking.name} alt={`Ver ${parking.name} en el mapa`} eventHandlers={{ click: () => selectParking(parking.id) }}>
                      <Popup><strong>{parking.name}</strong><p>{parking.address}</p><p>{parking.availableSpaces} de {parking.totalSpaces} plazas libres</p><button className="btn btn-outline btn-xs" onClick={() => selectParking(parking.id)}>Ver información</button></Popup>
                    </Marker>)}
                  </MapContainer>
                </div>
                <p className="public-parking-note">Verde: hay plazas libres. Gris: sin plazas libres registradas.</p>
              </div>
              <aside className="map-side-panel public-parking-map-details" aria-label="Información del parqueo seleccionado" aria-live="polite">
                {!selected ? <p>Selecciona un marcador o pulsa «Ver en mapa» en una tarjeta para consultar el parqueo.</p> : <>
                  <h3>{selected.name}</h3><p>{selected.address}</p>
                  <p><strong>{selected.availableSpaces} de {selected.totalSpaces} plazas libres</strong></p>
                  {origin && <p>{formatDistance(parkingDistanceKm(origin, selected))} en línea recta</p>}
                  <Link className="btn btn-primary btn-xs" to={`/parqueos/${selected.id}`}>Ver detalle y reservar</Link>
                  <h4>Tarifas</h4>
                  {selected.rates.length ? <ul>{selected.rates.map((rate, i) => <li key={`${rate.mode}-${i}`}>Bs. {currency.format(rate.amount)} / {rateLabels[rate.mode]}</li>)}</ul> : <p>Tarifa por confirmar</p>}
                  <h4>Horarios</h4>
                  {selected.schedules.length ? <ul>{selected.schedules.map((schedule, i) => <li key={`${schedule.day}-${i}`}>{dayLabels[schedule.day] ?? schedule.day}: {schedule.opens}–{schedule.closes}</li>)}</ul> : <p>Horario por confirmar</p>}
                  <button className="btn btn-outline btn-xs" onClick={() => selectParking(null)}>Cerrar selección</button>
                </>}
              </aside>
            </div>}
        </>}
    </div>
  </section>;
}
