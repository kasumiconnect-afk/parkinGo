import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { usePublicReviews } from '../../application/usePublicReviews';
import { useCrearCalificacionMutation } from '../../application/useCalificacionesMutations';
import { useAuthStore } from '../../../../store/useAuthStore';
import { normalizeSystemRole } from '../../../auth/domain/roleRouting';
import { isAxiosError } from 'axios';

export function PublicReviewsPanel({ parkingId }: { parkingId: string }) {
  const reviews = usePublicReviews(parkingId);
  const create = useCrearCalificacionMutation();
  const user = useAuthStore(state => state.isAuthenticated ? state.user : null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (comment.trim().length < 3 || comment.trim().length > 1000 || create.isPending) return;
    setMessage(''); setMessageError(false);
    try { await create.mutateAsync({ estacionamientoId: parkingId, puntaje: Number(rating), comentario: comment.trim() }); setComment(''); setMessage('Reseña publicada.'); }
    catch (error: unknown) { setMessageError(true); setMessage(isAxiosError<{ message?: string }>(error) ? error.response?.data?.message ?? 'No se pudo publicar la reseña.' : 'No se pudo publicar la reseña.'); }
  }
  return <section className="public-reviews-panel" aria-label="Reseñas del parqueo" style={{ marginTop: 32 }}>
    <h2>Reseñas</h2>
    {reviews.isPending ? <p role="status">Cargando reseñas…</p> : reviews.isError ? <div role="alert">No pudimos cargar las reseñas. <button onClick={() => void reviews.refetch()}>Reintentar reseñas</button></div> : <>
      <p>{reviews.data.total ? `${reviews.data.promedio} / 5 · ${reviews.data.total} opiniones` : 'Aún no hay reseñas para este parqueo.'}</p>
      {reviews.data.items.map(item => <article key={item.id} style={{ borderBottom: '1px solid #CBD5E1', padding: '12px 0', overflowWrap: 'anywhere' }}><p><strong>{item.autor}</strong> · {item.puntaje} / 5 · {new Date(item.fechaCreado).toLocaleDateString('es-BO')}</p><p>{item.comentario}</p></article>)}
    </>}
    {normalizeSystemRole(user?.role) === 'DRIVER' ? <form onSubmit={event => void submit(event)} style={{ display: 'grid', gap: 12, marginTop: 20 }}>
      <label>Puntaje<select aria-label="Puntaje de la reseña" value={rating} onChange={event => setRating(event.target.value)}>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} estrellas</option>)}</select></label>
      <label>Tu reseña<textarea aria-label="Tu reseña" minLength={3} maxLength={1000} required value={comment} onChange={event => setComment(event.target.value)} /></label>
      <p>Tu comentario y tu nombre se mostrarán públicamente. Evita incluir datos personales.</p>
      <button className="btn btn-primary" disabled={create.isPending || comment.trim().length < 3}>{create.isPending ? 'Publicando…' : 'Publicar reseña'}</button>
    </form> : <p>{user ? 'Solo las cuentas de conductor pueden publicar reseñas.' : <Link to="/auth?mode=login">Inicia sesión como conductor para publicar una reseña.</Link>}</p>}
    {message && <p role={messageError ? 'alert' : 'status'} style={{color:messageError ? '#B91C1C' : '#006D36'}}>{message}</p>}
  </section>;
}
