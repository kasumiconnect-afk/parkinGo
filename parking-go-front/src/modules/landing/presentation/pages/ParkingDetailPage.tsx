import { Link, useParams } from 'react-router';
import { FavoriteButton } from '../components/FavoriteButton';
import { PublicReviewsPanel } from '../../../calificaciones/presentation/components/PublicReviewsPanel';
import { useFeaturedParkings } from '../../application/useFeaturedParkings';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { currency, dayLabels, rateLabels } from '../components/parkingPresentation';
import { useAuthStore } from '../../../../store/useAuthStore';
import { normalizeSystemRole, getDefaultDashboardRoute } from '../../../auth/domain/roleRouting';
import { reservationAuthPath, reservationDashboardPath, validParkingId } from '../../../auth/domain/reservationNavigation';
import '../components/PublicParkingCatalog.css';

export function ParkingDetailPage() {
  useScrollReveal();
  const { parkingId } = useParams();
  const { parkings, loading, error, refetch } = useFeaturedParkings();
  const { isAuthenticated, user } = useAuthStore();
  const parking = validParkingId(parkingId) ? parkings.find(item => item.id === parkingId) : null;
  const driver = normalizeSystemRole(user?.role) === 'DRIVER';
  const reservable = parking && parking.availableSpaces > 0 && parking.rates.some(rate => (rate.mode === 'HORA' || rate.mode === 'DIA') && Number.isFinite(rate.amount) && rate.amount >= 0);
  return <><Navbar /><main className="public-parking-detail container" aria-label="Detalle del parqueo">
    <Link to="/#explorar">← Volver al catálogo</Link>
    {loading ? <p role="status">Cargando detalle del parqueo…</p>
      : error ? <div role="alert"><p>No pudimos cargar el detalle.</p><button className="btn btn-primary" onClick={() => { void refetch(); }}>Reintentar</button></div>
      : !parking ? <div role="status"><h1>Parqueo no disponible</h1><p>Puede haber sido retirado o estar pendiente de aprobación.</p></div>
      : <>
        <h1>{parking.name}</h1><p>{parking.address}</p>
        <FavoriteButton parkingId={parking.id} name={parking.name} />
        <p className="public-parking-note">Los favoritos se guardan en este navegador, separados por cuenta.</p>
        <div className="public-parking-gallery">{parking.photos.length ? parking.photos.map(url => <img key={url} src={url} alt={`Foto de ${parking.name}`} onError={event => { event.currentTarget.hidden = true; }} />) : <p>Fotos por confirmar</p>}</div>
        <p><strong>{parking.availableSpaces} de {parking.totalSpaces} plazas libres</strong></p>
        <p>La disponibilidad puede cambiar; se comprobará nuevamente antes de reservar.</p>
        <div className="public-parking-detail-columns">
          <section><h2>Tarifas</h2>{parking.rates.length ? <ul>{parking.rates.map((rate, i) => <li key={`${rate.mode}-${i}`}>Bs. {currency.format(rate.amount)} / {rateLabels[rate.mode]}</li>)}</ul> : <p>Tarifa por confirmar</p>}</section>
          <section><h2>Horarios</h2>{parking.schedules.length ? <ul>{parking.schedules.map((schedule, i) => <li key={`${schedule.day}-${i}`}>{dayLabels[schedule.day] ?? schedule.day}: {schedule.opens}–{schedule.closes}</li>)}</ul> : <p>Horario por confirmar</p>}</section>
        </div>
        {!reservable ? <p role="status">No es posible iniciar una reserva: no hay plazas libres o tarifa por hora o día habilitada.</p>
          : isAuthenticated && !driver ? <div role="status"><p>Las reservas desde la portada requieren una cuenta de conductor. Tu cuenta conserva sus permisos actuales.</p><Link to={getDefaultDashboardRoute(user?.role)}>Ir a mi panel</Link></div>
          : <div className="public-parking-detail-actions"><Link className="btn btn-primary" to={isAuthenticated ? reservationDashboardPath(parking.id) : reservationAuthPath(parking.id)}>Reservar este parqueo</Link>
            {!isAuthenticated && <Link className="btn btn-outline" to={reservationAuthPath(parking.id, 'register')}>Crear cuenta de conductor</Link>}
          </div>}
        <PublicReviewsPanel key={parking.id} parkingId={parking.id} />
      </>}
  </main><Footer /></>;
}
