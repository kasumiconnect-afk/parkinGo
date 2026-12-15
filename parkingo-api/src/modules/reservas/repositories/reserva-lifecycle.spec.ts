import { describe, expect, it, vi } from 'vitest';
import { PrismaReservaRepository } from './prisma-reserva.repository.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { VerificarAccesoReservaAction } from '../actions/verificar-acceso-reserva.action.js';
import { ReservaRepository } from './reserva.repository.js';

function setup(estado = 'CONFIRMADA', movimientos: Array<{ tipoMovimiento: string }> = [], secondExited = false) {
  const actual = {
    id: 'reserva', estado,
    detalles: [
      { id: 'detalle-1', espacioId: 'espacio-1', movimientos },
      { id: 'detalle-2', espacioId: 'espacio-2', movimientos: secondExited ? [{ tipoMovimiento: 'SALIDA' }] : [] },
    ],
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'reserva' }]),
    reservacion: { findUnique: vi.fn().mockResolvedValue(actual), update: vi.fn().mockResolvedValue(actual) },
    movimiento: { create: vi.fn().mockResolvedValue({}) },
    espacio: { update: vi.fn().mockResolvedValue({}) },
    pago: { create: vi.fn().mockResolvedValue({}) },
    detalleReservacion: { findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn(), findFirst: vi.fn().mockResolvedValue(null) },
  };
  const prisma = { $transaction: (run: (transaction: typeof tx) => Promise<unknown>) => run(tx) };
  return { tx, repository: new PrismaReservaRepository(prisma as unknown as PrismaService) };
}

describe('Recorrido de reserva: transiciones y plazas', () => {
  it('entrada ocupa solo la plaza elegida y cambia la boleta a EN_CURSO', async () => {
    const { tx, repository } = setup();
    await repository.registrarMovimiento('reserva', 'detalle-1', 'ENTRADA', 'operador');
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.movimiento.create).toHaveBeenCalledOnce();
    expect(tx.espacio.update).toHaveBeenCalledWith({ where: { id: 'espacio-1' }, data: { estado: 'OCUPADO' } });
    expect(tx.reservacion.update.mock.calls[0][0].data.estado).toBe('EN_CURSO');
  });

  it('salida de una plaza conserva EN_CURSO mientras falten otras salidas', async () => {
    const { tx, repository } = setup('EN_CURSO', [{ tipoMovimiento: 'ENTRADA' }]);
    await repository.registrarMovimiento('reserva', 'detalle-1', 'SALIDA');
    expect(tx.reservacion.update.mock.calls[0][0].data.estado).toBe('EN_CURSO');
    expect(tx.espacio.update.mock.calls[0][0].data.estado).toBe('DISPONIBLE');
  });

  it('solo la última salida completa la boleta', async () => {
    const { tx, repository } = setup('EN_CURSO', [{ tipoMovimiento: 'ENTRADA' }], true);
    await repository.registrarMovimiento('reserva', 'detalle-1', 'SALIDA');
    expect(tx.reservacion.update.mock.calls[0][0].data.estado).toBe('COMPLETADA');
  });

  it.each(['PENDIENTE_PAGO', 'CANCELADA', 'COMPLETADA'])('rechaza ingreso en estado %s', async (estado) => {
    const { tx, repository } = setup(estado);
    await expect(repository.registrarMovimiento('reserva', 'detalle-1', 'ENTRADA')).rejects.toThrow();
    expect(tx.movimiento.create).not.toHaveBeenCalled();
  });

  it.each([
    ['ENTRADA', ['ENTRADA']], ['SALIDA', []], ['SALIDA', ['ENTRADA', 'SALIDA']],
  ] as const)('rechaza %s incompatible incluso si la validación anterior quedó desactualizada', async (tipo, previos) => {
    const { tx, repository } = setup('EN_CURSO', previos.map(tipoMovimiento => ({ tipoMovimiento })));
    await expect(repository.registrarMovimiento('reserva', 'detalle-1', tipo)).rejects.toThrow();
    expect(tx.movimiento.create).not.toHaveBeenCalled();
  });

  it('rechaza detalles ajenos a la reserva', async () => {
    const { repository } = setup();
    await expect(repository.registrarMovimiento('reserva', 'detalle-ajeno', 'ENTRADA')).rejects.toThrow();
  });

  it('no libera plazas al intentar cancelar una boleta en curso', async () => {
    const { tx, repository } = setup('EN_CURSO');
    await expect(repository.cancelar('reserva')).rejects.toThrow();
    expect(tx.espacio.update).not.toHaveBeenCalled();
  });

  it('no duplica un pago confirmado durante otra petición', async () => {
    const { tx, repository } = setup();
    await expect(repository.registrarPagoYConfirmar('reserva', { monto: 10, metodoPago: 'EFECTIVO' })).rejects.toThrow();
    expect(tx.pago.create).not.toHaveBeenCalled();
  });

  it('revalida colisiones dentro de la transacción antes de crear una boleta', async () => {
    const { tx, repository } = setup();
    tx.detalleReservacion.findFirst.mockResolvedValue({ espacioId: 'espacio-1' });
    await expect(repository.create({ codigoReserva: 'TKT-TEST', qrToken: 'TKT-TEST', total: 5, modalidad: 'HORA', estacionamientoId: 'parqueo', clienteId: 'cliente', detalles: [{ espacioId: 'espacio-1', inicioReserva: new Date(), finReserva: new Date(Date.now() + 3600000), precioUnitarioAplicado: 5, subtotal: 5 }] })).rejects.toThrow('acaba de reservarse');
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
  });
});

describe('Verificación de acceso: contexto y detalle', () => {
  function verifier(assigned = true, pendingQr = false) {
    const reserva = {
      id: 'reserva', codigoReserva: 'TKT-TEST', estacionamientoId: 'parqueo', estado: 'EN_CURSO', total: 10,
      cliente: { firstName: 'Cliente', lastName: 'Demo' }, pagos: [{ metodoPago: 'EFECTIVO', estado: 'COMPLETADO' }],
      detalles: [
        { id: 'uno', espacio: { codigoEspacio: 'A1' }, movimientos: [{ tipoMovimiento: 'ENTRADA', fechaHora: new Date() }] },
        { id: 'dos', espacio: { codigoEspacio: 'A2' }, movimientos: [] },
      ],
    };
    const record = pendingQr ? { ...reserva, estado: 'PENDIENTE_PAGO', pagos: [], qrToken: 'PARKINGO:PROTECTED_PENDING_PAYMENT:TKT-TEST' } : reserva;
    const repo = { findByCodigo: vi.fn().mockResolvedValue(record), findByQrToken: vi.fn() };
    const prisma = { estacionamiento: { findUnique: vi.fn().mockResolvedValue({ tenant: { usuarioId: 'owner' }, operadores: assigned ? [{ id: 'op' }] : [] }) } };
    return new VerificarAccesoReservaAction(repo as unknown as ReservaRepository, prisma as unknown as PrismaService);
  }

  it('una plaza sin ingreso sigue ofreciendo entrada aunque otra ya esté dentro', async () => {
    const result = await verifier().execute({ id: 'op' }, { token: 'TKT-TEST', detalleReservacionId: 'dos' });
    expect(result.valido).toBe(true);
    expect(result.siguienteAccion).toBe('ENTRADA');
    expect(result.espacioCodigo).toBe('A2');
  });
  it('la plaza dentro ofrece salida', async () => {
    const result = await verifier().execute({ id: 'op' }, { token: 'TKT-TEST', detalleReservacionId: 'uno' });
    expect(result.siguienteAccion).toBe('SALIDA');
  });
  it('rechaza operador ajeno al parqueo', async () => {
    expect((await verifier(false).execute({ id: 'op' }, { token: 'TKT-TEST' })).valido).toBe(false);
  });
  it('rechaza otro parqueo y detalles ajenos', async () => {
    expect((await verifier().execute({ id: 'op' }, { token: 'TKT-TEST', estacionamientoId: 'otro' })).valido).toBe(false);
    expect((await verifier().execute({ id: 'op' }, { token: 'TKT-TEST', detalleReservacionId: 'ajeno' })).valido).toBe(false);
  });
  it('no interpreta un QR digital pendiente como efectivo cobrable', async () => {
    const result = await verifier(true, true).execute({ id: 'op' }, { token: 'TKT-TEST', detalleReservacionId: 'dos' });
    expect(result.valido).toBe(false);
    expect(result.metodoPago).toBe('QR');
    expect(result.requiereCobroEfectivo).toBe(false);
  });
});
