import { describe, expect, it, vi } from 'vitest';
import { QrPaymentStrategy } from './qr-payment.strategy.js';
import { QrEstaticoRepository } from '../repositories/qr-estatico.repository.js';
import { ConfirmarPagoReservaAction } from '../actions/confirmar-pago-reserva.action.js';
import { IniciarPagoReservaAction } from '../actions/iniciar-pago-reserva.action.js';
import { ReservaRepository } from '../repositories/reserva.repository.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { PaymentStrategyResolver } from './payment-strategy.resolver.js';
import { EfectivoPaymentStrategy } from './efectivo-payment.strategy.js';

const qr = {
  imagenUrl: '/uploads/payment_qr/test.jpeg',
  banco: 'Banco de prueba',
  titular: 'Titular de prueba',
  validoHasta: '2099-12-21T04:00:00.000Z',
};
const params = {
  reservacionId: 'reservation',
  codigoReserva: 'TKT-TEST',
  montoTotal: 10,
  clienteId: 'driver',
  estacionamientoId: 'parking',
};
function strategy(value: typeof qr | null = qr) {
  const repository = {
    findByEstacionamiento: vi.fn().mockResolvedValue(value),
  };
  return {
    repository,
    qrStrategy: new QrPaymentStrategy(
      repository as unknown as QrEstaticoRepository,
    ),
  };
}
describe('QR estático y confirmación manual', () => {
  it('entrega la imagen original del parqueo sin generar un payload bancario propio', async () => {
    const { repository, qrStrategy } = strategy();
    const result = await qrStrategy.iniciarPago(params);
    expect(repository.findByEstacionamiento).toHaveBeenCalledWith('parking');
    expect(result.qrData).toEqual({ ...qr, expiraEn: qr.validoHasta });
    expect(result.confirmacionManual).toBe(true);
    expect(result.instrucciones).toContain('pendiente');
    expect(result.qrData).not.toHaveProperty('qrTextoPayload');
  });
  it('no inventa QR cuando el parqueo no tiene configuración', async () => {
    await expect(strategy(null).qrStrategy.iniciarPago(params)).rejects.toThrow(
      'no tiene un QR',
    );
  });
  it('rechaza una imagen bancaria vencida', async () => {
    await expect(
      strategy({
        ...qr,
        validoHasta: '2020-12-21T04:00:00Z',
      }).qrStrategy.iniciarPago(params),
    ).rejects.toThrow('venció');
  });
  it.each(['DRIVER', 'GENERAL_ADMIN', 'OPERATOR'])(
    'la estrategia no confirma con rol %s',
    async (role) => {
      await expect(
        strategy().qrStrategy.confirmarPago({
          reservacionId: 'r',
          montoTotal: 10,
          usuarioCobradorId: 'person',
          rolCobrador: role,
          confirmadoManualmente: true,
        }),
      ).rejects.toThrow('personal autorizado');
    },
  );
  it('exige confirmación explícita del operador', async () => {
    await expect(
      strategy().qrStrategy.confirmarPago({
        reservacionId: 'r',
        montoTotal: 10,
        usuarioCobradorId: 'op',
        rolCobrador: 'PARKING_OPERATOR',
      }),
    ).rejects.toThrow('verificaste el abono');
  });
});

function actionSetup() {
  const now = Date.now();
  const reservation = {
    id: 'reservation',
    codigoReserva: 'TKT-TEST',
    clienteId: 'driver',
    estacionamientoId: 'parking',
    estado: 'PENDIENTE_PAGO',
    total: 10,
    fechaCreacion: new Date(now),
    qrToken: 'PARKINGO:PROTECTED_PENDING_PAYMENT:TKT-TEST',
    pagos: [{ estado: 'PENDIENTE', metodoPago: 'QR' }],
    detalles: [
      {
        id: 'detail',
        espacioId: 'space',
        inicioReserva: new Date(now),
        finReserva: new Date(now + 3600000),
        movimientos: [],
        serviciosExtras: [],
        espacio: { codigoEspacio: 'A1', tipo: 'AUTO' },
      },
    ],
    estacionamiento: { nombre: 'Parqueo', direccion: 'Dirección' },
    cliente: { firstName: 'Cliente', lastName: 'Prueba' },
  };
  const repo = {
    findById: vi.fn().mockResolvedValue(reservation),
    registrarPagoYConfirmar: vi
      .fn()
      .mockResolvedValue({ ...reservation, estado: 'CONFIRMADA' }),
  };
  const prisma = {
    estacionamiento: {
      findUnique: vi
        .fn()
        .mockResolvedValue({
          tenant: { usuarioId: 'owner' },
          operadores: [{ id: 'operator' }],
        }),
    },
  };
  const resolver = new PaymentStrategyResolver(
    new EfectivoPaymentStrategy(),
    strategy().qrStrategy,
  );
  return {
    repo,
    prisma,
    reservation,
    action: new ConfirmarPagoReservaAction(
      repo as unknown as ReservaRepository,
      prisma as unknown as PrismaService,
      resolver,
    ),
    start: new IniciarPagoReservaAction(
      repo as unknown as ReservaRepository,
      resolver,
    ),
  };
}
describe('Permisos y aislamiento del cobro manual QR', () => {
  it('conductor no confirma su propio pago', async () => {
    const { action, repo } = actionSetup();
    await expect(
      action.execute(
        'reservation',
        { id: 'driver', role: 'DRIVER' },
        { metodoPago: 'QR', confirmadoManualmente: true },
      ),
    ).rejects.toThrow('personal autorizado');
    expect(repo.registrarPagoYConfirmar).not.toHaveBeenCalled();
  });
  it.each(['PARKING_OPERATOR', 'HOST', 'PARKING_ADMIN'])(
    'personal %s ajeno no confirma pagos de otro parqueo',
    async (role) => {
      const { action, repo } = actionSetup();
      await expect(
        action.execute(
          'reservation',
          { id: 'other', role },
          { metodoPago: 'QR', confirmadoManualmente: true },
        ),
      ).rejects.toThrow('otro parqueo');
      expect(repo.registrarPagoYConfirmar).not.toHaveBeenCalled();
    },
  );
  it.each([
    ['operator', 'PARKING_OPERATOR'],
    ['owner', 'PARKING_ADMIN'],
    ['owner', 'HOST'],
    ['root', 'SUPER_ADMIN'],
  ])(
    'personal autorizado %s registra la confirmación y quién la hizo',
    async (id, role) => {
      const { action, repo } = actionSetup();
      await action.execute(
        'reservation',
        { id, role },
        { metodoPago: 'QR', confirmadoManualmente: true },
      );
      expect(repo.registrarPagoYConfirmar).toHaveBeenCalledWith(
        'reservation',
        expect.objectContaining({
          metodoPago: 'QR',
          monto: 10,
          operadorId: id,
          qrToken: expect.stringContaining('PARKINGO:v1:'),
        }),
      );
    },
  );
  it('no confirma sin marcar la verificación manual', async () => {
    const { action, repo } = actionSetup();
    await expect(
      action.execute(
        'reservation',
        { id: 'operator', role: 'PARKING_OPERATOR' },
        { metodoPago: 'QR' },
      ),
    ).rejects.toThrow('verificaste');
    expect(repo.registrarPagoYConfirmar).not.toHaveBeenCalled();
  });
  it('no revela las instrucciones de otra reserva a un conductor', async () => {
    await expect(
      actionSetup().start.execute(
        'reservation',
        { id: 'other', role: 'DRIVER' },
        { metodoPago: 'QR' },
      ),
    ).rejects.toThrow('titular');
  });
  it('iniciar el pago no lo acredita y respeta el límite de la reserva', async () => {
    const { start, repo } = actionSetup();
    const result = await start.execute(
      'reservation',
      { id: 'driver', role: 'DRIVER' },
      { metodoPago: 'QR' },
    );
    expect(result.qrData?.imagenUrl).toBe(qr.imagenUrl);
    expect(Date.parse(result.qrData!.expiraEn)).toBeLessThan(
      Date.now() + 16 * 60000,
    );
    expect(repo.registrarPagoYConfirmar).not.toHaveBeenCalled();
  });
  it('una reserva ya confirmada no se cobra dos veces', async () => {
    const { action, reservation, repo } = actionSetup();
    reservation.estado = 'CONFIRMADA';
    await expect(
      action.execute(
        'reservation',
        { id: 'operator', role: 'PARKING_OPERATOR' },
        { metodoPago: 'QR', confirmadoManualmente: true },
      ),
    ).rejects.toThrow('PENDIENTE_PAGO');
    expect(repo.registrarPagoYConfirmar).not.toHaveBeenCalled();
  });
});
