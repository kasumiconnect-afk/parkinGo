import { describe, expect, it, vi } from 'vitest';
import { ListarCatalogoPublicoAction } from './listar-catalogo-publico.action.js';
import { EstacionamientoRepository } from '../repositories/estacionamiento.repository.js';

function setup(records: unknown[]) {
  const repository = { findCatalogo: vi.fn().mockResolvedValue(records) };
  return new ListarCatalogoPublicoAction(repository as unknown as EstacionamientoRepository);
}

const approved = {
  id: 'public-id', nombre: 'Parqueo aprobado', estado: 'APROBADO', direccion: 'Direccion publica',
  latitud: -17.78, longitud: -63.18,
  tenantId: 'private-tenant', tenant: { usuarioId: 'private-owner', email: 'privado@example.com' },
  motivoRechazo: 'Informacion interna', verificationDocuments: [{ fileUrl: '/documento.pdf' }],
  fotos: [{ id: 'private-photo-id', url: '/uploads/estacionamientos/foto.jpg' }],
  horarios: [{ id: 'private-schedule-id', horario: { dia: 'LUNES', horaInicio: '07:00', horaCierre: '23:00', tenantId: 'private-tenant' } }],
  niveles: [{ id: 'private-level', espacios: [
    { id: 'private-space-1', estado: 'DISPONIBLE' },
    { id: 'private-space-2', estado: 'OCUPADO' },
    { id: 'private-space-3', estado: 'MANTENIMIENTO' },
  ] }],
  tarifas: [{ id: 'private-rate-1', estado: 'ACTIVO', modalidad: 'HORA', monto: 5 },
    { id: 'private-rate-2', estado: 'INACTIVO', modalidad: 'DIA', monto: 25 }],
};

describe('Catalogo publico: campos limitados y estados', () => {
  it('excluye pendientes, rechazados e inhabilitados aunque el repositorio los devuelva', async () => {
    const records = ['PENDIENTE', 'RECHAZADO', 'INHABILITADO'].map(estado => ({ ...approved, estado }));
    const result = await setup([...records, approved]).execute();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('public-id');
  });

  it('publica solo campos permitidos, cuenta disponibles y excluye tarifas inactivas', async () => {
    const [result] = await setup([approved]).execute();
    expect(Object.keys(result).sort()).toEqual([
      'id', 'nombre', 'direccion', 'latitud', 'longitud', 'fotos',
      'totalEspacios', 'espaciosDisponibles', 'horarios', 'tarifas',
    ].sort());
    expect(result.totalEspacios).toBe(3);
    expect(result.espaciosDisponibles).toBe(1);
    expect(result.tarifas).toEqual([{ modalidad: 'HORA', monto: 5 }]);
    expect(result.horarios).toEqual([{ dia: 'LUNES', horaInicio: '07:00', horaCierre: '23:00' }]);
    const json = JSON.stringify(result);
    expect(json).not.toContain('private-');
    expect(json).not.toContain('privado@example.com');
    expect(json).not.toContain('/documento.pdf');
  });

  it('responde vacio sin inventar parqueos ni valores', async () => {
    expect(await setup([]).execute()).toEqual([]);
    const [result] = await setup([{ ...approved, fotos: [], horarios: [], niveles: [], tarifas: [] }]).execute();
    expect(result.fotos).toEqual([]);
    expect(result.horarios).toEqual([]);
    expect(result.tarifas).toEqual([]);
    expect(result.totalEspacios).toBe(0);
    expect(result.espaciosDisponibles).toBe(0);
  });
});
