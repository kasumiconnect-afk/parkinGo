import { describe, it, expect, vi } from 'vitest';
import {
  cleanParkingName,
  parkingNameKey,
  DUPLICATE_PARKING_NAME,
} from '../utils/parking-name.policy.js';
import { PrismaEstacionamientoRepository } from '../repositories/prisma-estacionamiento.repository.js';
import type { PrismaService } from '../../../database/prisma/prisma.service.js';
import type {
  EstacionamientoRepository,
  EstacionamientoWithRelations,
} from '../repositories/estacionamiento.repository.js';
import { ActualizarNombreAction } from './actualizar-nombre.action.js';
import { RegistrarEstacionamientoAction } from './registrar-estacionamiento.action.js';
import type { ImageUploadService } from '../services/image-upload.service.js';
import type { EstacionamientoProvisioningContext } from '../strategies/estacionamiento-provisioning.context.js';
import { EstacionamientoMapper } from '../mappers/estacionamiento.mapper.js';
import type { RegistrarEstacionamientoDto } from '../dto/registrar-estacionamiento.dto.js';
describe('Nombres de parqueos', () => {
  for (const name of [
    ' PARQUEO   CENTRAL ',
    'Párqueo Central',
    'parqueo central',
    'Parqueo\nCentral',
  ])
    it(`normaliza ${name}`, () =>
      expect(parkingNameKey(name)).toBe('parqueo central'));
  it('limpia espacios sin perder tildes ni capitalización visible', () => {
    expect(cleanParkingName('  Párqueo   Central ')).toBe('Párqueo Central');
    for (const name of ['', '    ', ' a '])
      expect(() => cleanParkingName(name)).toThrow();
    expect(parkingNameKey('Central Norte')).not.toBe(
      parkingNameKey('Central Sur'),
    );
  });
  it('consulta solo nombres y excluye el propio identificador, sin filtrar estados', async () => {
    const findMany = vi.fn(async () => [{ nombre: 'Párqueo   Central' }]);
    const repo = new PrismaEstacionamientoRepository({
      estacionamiento: { findMany },
    } as unknown as PrismaService);
    expect(await repo.existsNombre('parqueo central', 'own')).toBe(true);
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { not: 'own' } },
      select: { nombre: true },
    });
    expect(await repo.existsNombre('Parqueo Sur')).toBe(false);
  });
  it('la persistencia rechaza un duplicado antes de crear', async () => {
    const transaction = vi.fn();
    const repo = new PrismaEstacionamientoRepository({
      estacionamiento: { findMany: vi.fn(async () => [{ nombre: 'Central' }]) },
      $transaction: transaction,
    } as unknown as PrismaService);
    await expect(
      repo.create({
        nombre: ' central ',
        direccion: 'x',
        latitud: 0,
        longitud: 0,
        tenantId: 't',
        fotosUrls: [],
        horarios: [],
      }),
    ).rejects.toThrow(DUPLICATE_PARKING_NAME);
    expect(transaction).not.toHaveBeenCalled();
  });
  it('edición persiste solamente el nombre limpio', async () => {
    const update = vi.fn(async () => ({}));
    const repo = new PrismaEstacionamientoRepository({
      estacionamiento: { findMany: vi.fn(async () => []), update },
    } as unknown as PrismaService);
    await repo.actualizarNombre('own', '  Nuevo   Parqueo ');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'own' },
        data: { nombre: 'Nuevo Parqueo' },
      }),
    );
  });
  it('un nombre ocupado impide actualizar', async () => {
    const update = vi.fn();
    const repo = new PrismaEstacionamientoRepository({
      estacionamiento: {
        findMany: vi.fn(async () => [{ nombre: 'Central' }]),
        update,
      },
    } as unknown as PrismaService);
    await expect(repo.actualizarNombre('own', 'CENTRAL')).rejects.toThrow(
      DUPLICATE_PARKING_NAME,
    );
    expect(update).not.toHaveBeenCalled();
  });
  it('comprueba propiedad antes de intentar renombrar', async () => {
    const update = vi.fn();
    const row = { tenant: { usuarioId: 'owner' } };
    const action = new ActualizarNombreAction({
      findById: vi.fn(async () => row),
      actualizarNombre: update,
    } as unknown as EstacionamientoRepository);
    await expect(action.execute('id', 'Nuevo', 'foreign')).rejects.toThrow(
      'propietario',
    );
    expect(update).not.toHaveBeenCalled();
  });
  it('avisa si no existe el parqueo', async () => {
    const action = new ActualizarNombreAction({
      findById: vi.fn(async () => null),
    } as unknown as EstacionamientoRepository);
    await expect(action.execute('id', 'Nuevo', 'owner')).rejects.toThrow(
      'no encontrado',
    );
  });
  it('propietario puede conservar su nombre o cambiarlo', async () => {
    const row = {
      tenant: { usuarioId: 'owner' },
    } as unknown as EstacionamientoWithRelations;
    const update = vi.fn(async () => row);
    const spy = vi
      .spyOn(EstacionamientoMapper, 'toResponseDto')
      .mockReturnValue({ nombre: 'Central' } as ReturnType<
        typeof EstacionamientoMapper.toResponseDto
      >);
    try {
      await new ActualizarNombreAction({
        findById: vi.fn(async () => row),
        actualizarNombre: update,
      } as unknown as EstacionamientoRepository).execute(
        'own',
        ' Central ',
        'owner',
      );
      expect(update).toHaveBeenCalledWith('own', 'Central');
    } finally {
      spy.mockRestore();
    }
  });
  it('registro duplicado no procesa fotos ni crea tenants o parqueos', async () => {
    const preparePhotos = vi.fn(),
      getStrategy = vi.fn();
    const action = new RegistrarEstacionamientoAction(
      {
        existsNombre: vi.fn(async () => true),
      } as unknown as EstacionamientoRepository,
      { preparePhotos } as unknown as ImageUploadService,
      { getStrategy } as unknown as EstacionamientoProvisioningContext,
    );
    await expect(
      action.execute(
        { nombre: 'Central' } as RegistrarEstacionamientoDto,
        [],
        'owner',
      ),
    ).rejects.toThrow(DUPLICATE_PARKING_NAME);
    expect(preparePhotos).not.toHaveBeenCalled();
    expect(getStrategy).not.toHaveBeenCalled();
  });
  it('registro disponible sigue la estrategia original con nombre limpio', async () => {
    const provision = vi.fn(async () => ({}));
    const action = new RegistrarEstacionamientoAction(
      {
        existsNombre: vi.fn(async () => false),
      } as unknown as EstacionamientoRepository,
      { preparePhotos: vi.fn(async () => []) } as unknown as ImageUploadService,
      {
        getStrategy: vi.fn(() => ({ provision })),
      } as unknown as EstacionamientoProvisioningContext,
    );
    await action.execute(
      { nombre: '  Mi   Parqueo ' } as RegistrarEstacionamientoDto,
      [],
      'owner',
      undefined,
      'HOST',
    );
    expect(provision).toHaveBeenCalledWith(
      expect.objectContaining({
        dto: { nombre: 'Mi Parqueo' },
        roleName: 'HOST',
      }),
    );
  });
});
