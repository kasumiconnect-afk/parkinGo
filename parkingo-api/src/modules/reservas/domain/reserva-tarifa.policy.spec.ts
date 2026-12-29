import { describe, expect, it, vi } from 'vitest';
import { ReservaTarifaPolicy } from './reserva-tarifa.policy.js';
import { ReservaPriceAssembler } from './decorator/reserva-price.assembler.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { CotizarReservaAction } from '../actions/cotizar-reserva.action.js';
import { CrearReservaAction } from '../actions/crear-reserva.action.js';
import {
  ReservaRepository,
  type CreateReservaData,
} from '../repositories/reserva.repository.js';
import { EspaciosRealtimeService } from '../../realtime/services/espacios-realtime.service.js';

const rates = [
  { id: 'hour', modalidad: 'HORA', monto: 5, estado: 'ACTIVO' },
  { id: 'day', modalidad: 'DIA', monto: 40, estado: 'ACTIVO' },
];
function fixture() {
  const parking = {
    id: 'park',
    estado: 'APROBADO',
    horarios: ['DOMINGO','LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'].map(dia=>({horario:{dia,horaInicio:'00:00',horaCierre:'00:00'}})),
    nombre: 'Park',
    direccion: 'Street',
    tarifas: structuredClone(rates),
    serviciosExtras: [{ id: 'extra', nombre: 'Lavado', precio: 10 }],
  };
  const space = { id: 'space', codigoEspacio: 'A1', tipo: 'AUTO', estado: 'DISPONIBLE' };
  const prisma = {
    vehiculo: { count: vi.fn(async () => 1) },
    estacionamiento: { findUnique: vi.fn(async () => parking) },
    espacio: {
      findMany: vi.fn(async () => [space]),
      findUnique: vi.fn(async () => null),
    },
    user: {
      findUnique: vi.fn(async () => ({
        id: 'driver',
        firstName: 'Conductor',
        lastName: 'Prueba',
        email: 'test@example.com',
      })),
    },
  };
  const repo = {
    verificarColisionEspacios: vi.fn(async () => []),
    create: vi.fn(async (data: CreateReservaData) => ({
      ...data,
      id: 'reservation',
      fechaCreacion: new Date(),
      estacionamiento: parking,
      cliente: {
        firstName: 'Conductor',
        lastName: 'Prueba',
        email: 'test@example.com',
      },
      detalles: data.detalles.map((item) => ({
        ...item,
        espacio: space,
        serviciosExtras: [],
      })),
    })),
  };
  return {
    prisma,
    space,
    parking,
    repo,
    quote: new CotizarReservaAction(prisma as unknown as PrismaService),
    create: new CrearReservaAction(
      repo as unknown as ReservaRepository,
      prisma as unknown as PrismaService,
      {} as EspaciosRealtimeService,
    ),
  };
}
describe('Tarifa por hora y día sin cambios de esquema', () => {
  const validPayload = () => ({ estacionamientoId: 'park', espacios: [{ espacioId: 'space', vehiculoId: 'vehicle', inicioReserva: new Date().toISOString(), finReserva: new Date(Date.now()+3600000).toISOString() }] });
  it('rechaza vehículo ajeno antes de persistir', async () => {
    const f=fixture();f.prisma.vehiculo.count.mockResolvedValue(0);
    await expect(f.create.execute({id:'driver',role:'DRIVER'},validPayload())).rejects.toThrow('pertenecer');expect(f.repo.create).not.toHaveBeenCalled();
  });
  it.each(['MANTENIMIENTO','OCUPADO'])('rechaza plaza %s', async estado => {
    const f=fixture();f.space.estado=estado;
    await expect(f.create.execute({id:'driver',role:'DRIVER'},validPayload())).rejects.toThrow('mantenimiento');expect(f.repo.create).not.toHaveBeenCalled();
  });
  it('no cotiza ni reserva parqueos sin aprobación', async () => {
    const f=fixture();f.parking.estado='PENDIENTE';
    await expect(f.quote.execute({estacionamientoId:'park',espacios:[{espacioId:'space',duracionHoras:1}]})).rejects.toThrow('aprobado');
    await expect(f.create.execute({id:'driver',role:'DRIVER'},validPayload())).rejects.toThrow('aprobado');expect(f.repo.create).not.toHaveBeenCalled();
  });
  it('no crea reservas con fecha de fin pasada', async () => {
    const f=fixture();const data=validPayload();data.espacios[0].inicioReserva=new Date(Date.now()-7200000).toISOString();data.espacios[0].finReserva=new Date(Date.now()-3600000).toISOString();
    await expect(f.create.execute({id:'driver',role:'DRIVER'},data)).rejects.toThrow('ya terminó');expect(f.repo.create).not.toHaveBeenCalled();
  });
  it('selecciona la tarifa de la modalidad, sin monto de respaldo', () => {
    expect(ReservaTarifaPolicy.seleccionar(rates, 'DIA').monto).toBe(40);
    expect(() => ReservaTarifaPolicy.seleccionar([], 'HORA')).toThrow(
      'vigente',
    );
    expect(() =>
      ReservaTarifaPolicy.seleccionar(
        [{ ...rates[1], estado: 'INACTIVO' }],
        'DIA',
      ),
    ).toThrow('vigente');
    expect(() => ReservaTarifaPolicy.modalidad('MES')).toThrow('Solo');
  });
  it.each([0, -24, 1, 23, 25, 36, Infinity, NaN])(
    'rechaza duración diaria %s',
    (horas) => {
      expect(() => ReservaTarifaPolicy.duracion(horas, 'DIA')).toThrow();
    },
  );
  it.each([24, 48, 168])('admite días completos: %s horas', (horas) => {
    expect(ReservaTarifaPolicy.duracion(horas, 'DIA')).toBe(horas);
  });
  it('conserva fraccionamiento horario y mínimo media hora', () => {
    expect(ReservaTarifaPolicy.duracion(0.1, 'HORA')).toBe(0.5);
    expect(ReservaTarifaPolicy.duracion(1.21, 'HORA')).toBe(1.3);
  });
  it('Decorator cobra días, no horas, y agrega extras por plaza una sola vez', () => {
    const result = ReservaPriceAssembler.calcularBoleta([
      {
        espacioId: 'a',
        codigoEspacio: 'A',
        precioBaseUnitario: 40,
        duracionHoras: 48,
        modalidad: 'DIA',
        extras: [
          {
            servicioExtraId: 'x',
            nombre: 'Lavado',
            precioUnitario: 10,
            cantidad: 2,
          },
        ],
      },
      {
        espacioId: 'b',
        codigoEspacio: 'B',
        precioBaseUnitario: 40,
        duracionHoras: 48,
        modalidad: 'DIA',
      },
    ]);
    expect(result.totalGeneral).toBe(180);
    expect(result.detallesEspacios[0]).toMatchObject({
      duracionHoras: 48,
      cantidadUnidades: 2,
      modalidad: 'DIA',
      subtotalBaseEspacio: 80,
      subtotalTotalEspacio: 100,
    });
  });
  it('tarifa horaria sigue calculándose con la misma cadena', () => {
    expect(
      ReservaPriceAssembler.calcularBoleta([
        {
          espacioId: 'a',
          codigoEspacio: 'A',
          precioBaseUnitario: 5,
          duracionHoras: 2,
        },
      ]).totalGeneral,
    ).toBe(10);
  });
  it('cotización y creación diaria coinciden y guardan la tarifa histórica diaria', async () => {
    const f = fixture();
    const quote = await f.quote.execute({
      estacionamientoId: 'park',
      modalidad: 'DIA',
      espacios: [
        {
          espacioId: 'space',
          duracionHoras: 48,
          serviciosExtras: [{ servicioExtraId: 'extra', cantidad: 1 }],
        },
      ],
    });
    const start = new Date(Date.now() + 60000);
    const end = new Date(start.getTime() + 48 * 3600000);
    const booking = await f.create.execute(
      { id: 'driver', role: 'DRIVER' },
      {
        estacionamientoId: 'park',
        modalidad: 'DIA',
        espacios: [
          {
            espacioId: 'space',
            inicioReserva: start.toISOString(),
            finReserva: end.toISOString(),
            serviciosExtras: [{ servicioExtraId: 'extra', cantidad: 1 }],
          },
        ],
      },
    );
    expect(quote.totalGeneral).toBe(90);
    expect(booking.total).toBe(90);
    expect(f.repo.create.mock.calls[0][0]).toMatchObject({
      modalidad: 'DIA',
      detalles: [{ tarifaId: 'day', precioUnitarioAplicado: 40, subtotal: 90 }],
    });
    f.parking.tarifas[1].monto = 500;
    expect(booking.total).toBe(90);
  });
  it('ausencia de modalidad conserva las horas', async () => {
    const f = fixture();
    expect(
      (
        await f.quote.execute({
          estacionamientoId: 'park',
          espacios: [{ espacioId: 'space', duracionHoras: 2 }],
        })
      ).totalGeneral,
    ).toBe(10);
  });
  it('no cotiza ni crea días si falta la tarifa diaria', async () => {
    const f = fixture();
    f.parking.tarifas = [rates[0]];
    await expect(
      f.quote.execute({
        estacionamientoId: 'park',
        modalidad: 'DIA',
        espacios: [{ espacioId: 'space', duracionHoras: 24 }],
      }),
    ).rejects.toThrow('diaria');
    await expect(
      f.create.execute(
        { id: 'driver', role: 'DRIVER' },
        { estacionamientoId: 'park', modalidad: 'DIA', espacios: [] },
      ),
    ).rejects.toThrow('diaria');
    expect(f.repo.create).not.toHaveBeenCalled();
  });
  it('rechaza fracciones diarias y colisiones antes de persistir', async () => {
    const f = fixture();
    const start = new Date(Date.now() + 60000);
    const payload = (hours: number) => ({
      estacionamientoId: 'park',
      modalidad: 'DIA' as const,
      espacios: [
        {
          espacioId: 'space',
          inicioReserva: start.toISOString(),
          finReserva: new Date(start.getTime() + hours * 3600000).toISOString(),
        },
      ],
    });
    await expect(
      f.create.execute({ id: 'driver', role: 'DRIVER' }, payload(25)),
    ).rejects.toThrow('24 horas');
    f.repo.verificarColisionEspacios.mockResolvedValue([
      { espacioId: 'space', conflictoCon: 'existing' },
    ] as never);
    await expect(
      f.create.execute({ id: 'driver', role: 'DRIVER' }, payload(24)),
    ).rejects.toThrow('conflicto');
    expect(f.repo.create).not.toHaveBeenCalled();
  });
});
