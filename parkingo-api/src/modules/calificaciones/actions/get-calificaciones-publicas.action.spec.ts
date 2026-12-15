import { describe, expect, it, vi } from 'vitest';
import { GetCalificacionesPublicasAction } from './get-calificaciones-publicas.action.js';
import { CalificacionRepository } from '../repositories/calificacion.repository.js';
import { EstacionamientoRepository } from '../../estacionamientos/repositories/estacionamiento.repository.js';

function setup(estado: string | null) {
  const reviews = { findByEstacionamientoId: vi.fn().mockResolvedValue([{
    id: 'review', puntaje: 4, comentario: 'Muy buena atención', fechaCreado: new Date('2026-12-14T12:00:00Z'),
    clienteId: 'private-user', cliente: { id: 'private-user', firstName: 'Conductor', lastName: 'Apellido privado', email: 'privado@example.com' },
    estacionamientoId: 'parking', estacionamiento: { nombre: 'Parqueo', tenantId: 'tenant-privado' },
  }]) };
  const parkings = { findById: vi.fn().mockResolvedValue(estado ? { estado } : null) };
  const action = new GetCalificacionesPublicasAction(reviews as unknown as CalificacionRepository, parkings as unknown as EstacionamientoRepository);
  return { action, reviews };
}
describe('Reseñas públicas', () => {
  it('limita la respuesta pública a la reseña, nombre y resumen reales', async () => {
    const result = await setup('APROBADO').action.execute('parking');
    expect(result).toEqual({ promedio: 4, total: 1, items: [{ id: 'review', puntaje: 4, comentario: 'Muy buena atención', autor: 'Conductor', fechaCreado: '2026-12-14T12:00:00.000Z' }] });
    expect(JSON.stringify(result)).not.toMatch(/privado|private|tenantId|clienteId|email/);
  });
  it.each([null, 'PENDIENTE', 'RECHAZADO', 'INHABILITADO'])('no publica reseñas de parqueos %s', async estado => {
    const { action, reviews } = setup(estado);
    await expect(action.execute('parking')).rejects.toThrow('Parqueo no disponible');
    expect(reviews.findByEstacionamientoId).not.toHaveBeenCalled();
  });
  it('devuelve un resumen vacío sin inventar puntajes', async () => {
    const { action, reviews } = setup('APROBADO');
    reviews.findByEstacionamientoId.mockResolvedValue([]);
    expect(await action.execute('parking')).toEqual({ promedio: 0, total: 0, items: [] });
  });
});
