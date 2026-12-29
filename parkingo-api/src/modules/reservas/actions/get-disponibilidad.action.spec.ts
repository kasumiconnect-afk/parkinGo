import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, it, expect, vi } from 'vitest';
import { GetDisponibilidadAction } from './get-disponibilidad.action.js';
import { disponibilidadDay } from '../domain/disponibilidad-fecha.js';

const id = 'parking';
const snapshot = { estacionamiento: { id, nombre: 'Prueba' }, plazas: [] };
function setup() {
  const repository = { read: vi.fn().mockResolvedValue(snapshot) };
  return { repository, action: new GetDisponibilidadAction(repository) };
}
describe('Calendario diario: fechas y permisos', () => {
  it('calcula medianoche de Bolivia y el final exclusivo del día', () => {
    const range = disponibilidadDay('2026-12-31');
    expect(range.inicio.toISOString()).toBe('2026-12-31T04:00:00.000Z');
    expect(range.fin.toISOString()).toBe('2027-01-01T04:00:00.000Z');
  });
  it('admite el día bisiesto válido', () =>
    expect(disponibilidadDay('2028-02-29').fin.toISOString()).toBe(
      '2028-03-01T04:00:00.000Z',
    ));
  it.each([
    '2026-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-00-01',
    '2026-12-00',
    '19/12/2026',
    '2026-12-19T10:00:00Z',
    '',
  ])('rechaza la fecha inválida %s', (fecha) =>
    expect(() => disponibilidadDay(fecha)).toThrow(BadRequestException),
  );
  it.each(['DRIVER', 'GENERAL_ADMIN', 'OPERATOR', 'UNKNOWN'])(
    'rechaza %s antes de consultar registros',
    async (roleName) => {
      const { repository, action } = setup();
      await expect(
        action.execute(id, '2026-12-19', { userId: 'u', roleName }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.read).not.toHaveBeenCalled();
    },
  );
  it('rechaza sesiones sin identificador', async () => {
    const { repository, action } = setup();
    await expect(
      action.execute(id, '2026-12-19', { roleName: 'SUPER_ADMIN' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.read).not.toHaveBeenCalled();
  });
  it.each(['HOST', 'PARKING_ADMIN'])(
    'limita %s a la propiedad',
    async (roleName) => {
      const { repository, action } = setup();
      const result = await action.execute(id, '2026-12-19', {
        userId: 'owner',
        roleName,
      });
      expect(repository.read).toHaveBeenCalledWith(
        id,
        { type: 'owner', userId: 'owner' },
        expect.any(Date),
        expect.any(Date),
      );
      expect(result.plazas).toEqual([]);
      expect(result.fecha).toBe('2026-12-19');
      expect(Number.isFinite(Date.parse(result.consultadoEn))).toBe(true);
    },
  );
  it('limita al operador a la asignación', async () => {
    const { repository, action } = setup();
    await action.execute(id, '2026-12-19', {
      userId: 'operator',
      roleName: 'PARKING_OPERATOR',
    });
    expect(repository.read).toHaveBeenCalledWith(
      id,
      { type: 'operator', userId: 'operator' },
      expect.any(Date),
      expect.any(Date),
    );
  });
  it('conserva el acceso de soporte del superadministrador', async () => {
    const { repository, action } = setup();
    await action.execute(id, '2026-12-19', { id: 'root', role: 'SUPER_ADMIN' });
    expect(repository.read).toHaveBeenCalledWith(
      id,
      { type: 'superadmin' },
      expect.any(Date),
      expect.any(Date),
    );
  });
  it('no entrega calendarios ajenos ni confirma si el parqueo existe', async () => {
    const { repository, action } = setup();
    repository.read.mockResolvedValue(null);
    await expect(
      action.execute(id, '2026-12-19', {
        userId: 'other',
        roleName: 'PARKING_ADMIN',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('propaga errores de base en vez de devolver disponibilidad vacía', async () => {
    const { repository, action } = setup();
    const error = new Error('Offline');
    repository.read.mockRejectedValue(error);
    await expect(
      action.execute(id, '2026-12-19', {
        userId: 'owner',
        roleName: 'PARKING_ADMIN',
      }),
    ).rejects.toBe(error);
  });
});
