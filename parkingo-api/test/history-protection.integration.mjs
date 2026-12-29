// Run against an isolated restored database only. The caller supplies its Prisma client.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { PrismaEspacioRepository } from '../dist/modules/estacionamientos/repositories/prisma-espacio.repository.js';
import { PrismaNivelRepository } from '../dist/modules/estacionamientos/repositories/prisma-nivel.repository.js';
import { PrismaTarifaRepository } from '../dist/modules/estacionamientos/repositories/prisma-tarifa.repository.js';
import { PrismaServicioExtraRepository } from '../dist/modules/estacionamientos/repositories/prisma-servicio-extra.repository.js';
import { PrismaEstacionamientoRepository } from '../dist/modules/estacionamientos/repositories/prisma-estacionamiento.repository.js';
import { PrismaVehiculoRepository } from '../dist/modules/vehiculos/repositories/prisma-vehiculo.repository.js';
import { PrismaTenantRepository } from '../dist/modules/tenants/repositories/prisma-tenant.repository.js';
import { PrismaUsuarioRepository } from '../dist/modules/usuarios/repositories/prisma-usuario.repository.js';
import { PrismaEmailVerificationTokenRepository } from '../dist/modules/auth/repositories/prisma-email-verification-token.repository.js';

export async function runHistoryProtection(prisma, databaseUrl) {
  const url = new URL(databaseUrl);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.port, '25433');
  assert.equal(url.pathname, '/parkingo_report_test');
  const repo = {
    espacio: new PrismaEspacioRepository(prisma), nivel: new PrismaNivelRepository(prisma),
    tarifa: new PrismaTarifaRepository(prisma), servicio: new PrismaServicioExtraRepository(prisma),
    estacionamiento: new PrismaEstacionamientoRepository(prisma), vehiculo: new PrismaVehiculoRepository(prisma),
    tenant: new PrismaTenantRepository(prisma), usuario: new PrismaUsuarioRepository(prisma),
  };
  const roles = Object.fromEntries((await prisma.role.findMany()).map(r => [r.name, r.id]));
  let checks = 0;
  const ok = text => console.log('OK: ' + text);
  async function fixture() {
    const tag = randomUUID();
    const user = async (label, role) => prisma.user.create({ data: {
      email: `history-${label}-${tag}@example.test`, ci: `${label}-${tag}`,
      firstName: 'Historial', lastName: label, password: 'isolated-fixture-no-login',
      roleId: roles[role], isVerified: true,
    } });
    const owner = await user('owner', 'PARKING_ADMIN');
    const driver = await user('driver', 'DRIVER');
    const operator = await user('operator', 'PARKING_OPERATOR');
    const tenant = await prisma.tenant.create({ data: { nombre: tag, nit: tag, razonSocial: tag, usuarioId: owner.id } });
    const park = await prisma.estacionamiento.create({ data: { tenantId: tenant.id, nombre: tag, direccion: 'Prueba aislada', latitud: -17.78, longitud: -63.18, estado: 'APROBADO' } });
    const level = await prisma.nivel.create({ data: { estacionamientoId: park.id, codigo: 'TEST' } });
    const space = await prisma.espacio.create({ data: { nivelId: level.id, codigoEspacio: 'H-01' } });
    const vehicle = await prisma.vehiculo.create({ data: { propietarioId: driver.id, placa: tag, modelo: 'Prueba', color: 'Blanco' } });
    const rate = await prisma.tarifa.create({ data: { estacionamientoId: park.id, descripcion: 'Test', monto: 10, modalidad: 'HORA' } });
    const extra = await prisma.servicioExtra.create({ data: { estacionamientoId: park.id, nombre: 'Test', precio: 5 } });
    return { owner, driver, operator, tenant, park, level, space, vehicle, rate, extra };
  }
  function bookingData(f, estado) {
    return { codigoReserva: randomUUID(), qrToken: 'isolated-fixture', total: 15, estado,
      estacionamientoId: f.park.id, clienteId: f.driver.id, operadorId: f.operator.id,
      pagos: { create: { monto: 15, estado: estado === 'PENDIENTE_PAGO' ? 'PENDIENTE' : 'COMPLETADO', metodoPago: 'EFECTIVO' } },
      detalles: { create: { espacioId: f.space.id, vehiculoId: f.vehicle.id, tarifaId: f.rate.id,
        inicioReserva: new Date(Date.now() - 7200000), finReserva: new Date(Date.now() - 3600000),
        precioUnitarioAplicado: 10, subtotal: 15, estado: estado === 'CANCELADA' ? 'CANCELADO' : 'ACTIVO',
        serviciosExtras: { create: { servicioExtraId: f.extra.id, precioUnitarioAplicado: 5, subtotal: 5 } },
        ...(estado === 'COMPLETADA' || estado === 'EN_CURSO' ? { movimientos: { create: [
          { tipoMovimiento: 'ENTRADA', operadorId: f.operator.id },
          ...(estado === 'COMPLETADA' ? [{ tipoMovimiento: 'SALIDA', operadorId: f.operator.id }] : []),
        ] } } : {}),
      } },
    };
  }
  function deletions(f) {
    return [ ['espacio',f.space.id], ['nivel',f.level.id], ['tarifa',f.rate.id], ['servicio',f.extra.id],
      ['vehiculo',f.vehicle.id], ['estacionamiento',f.park.id], ['tenant',f.tenant.id],
      ['usuario',f.driver.id], ['usuario',f.owner.id], ['usuario',f.operator.id] ];
  }
  const snapshot = id => prisma.reservacion.findUnique({ where: { id }, include: {
    pagos: true, detalles: { include: { movimientos: true, serviciosExtras: true, vehiculo: true, tarifa: true } },
  } });
  const totals = async () => Promise.all([prisma.reservacion.count(), prisma.detalleReservacion.count(), prisma.pago.count(), prisma.movimiento.count(), prisma.detalleServicioExtra.count()]);
  for (const status of ['PENDIENTE_PAGO','CONFIRMADA','EN_CURSO','COMPLETADA','CANCELADA']) {
    const f = await fixture();
    const booking = await prisma.reservacion.create({ data: bookingData(f, status) });
    const before = await snapshot(booking.id), counts = await totals();
    for (const [kind,id] of deletions(f)) {
      await assert.rejects(repo[kind].delete(id), error => error instanceof ConflictException && error.getStatus() === 409);
      checks++;
    }
    assert.deepEqual(await snapshot(booking.id), before);
    assert.deepEqual(await totals(), counts);
    ok(`${status}: diez borrados bloqueados, enlaces, pagos y movimientos intactos`);
  }
  const empty = await fixture();
  for (const [kind,id] of deletions(empty).filter(([kind]) => kind !== 'usuario')) { await repo[kind].delete(id); checks++; }
  for (const user of [empty.driver, empty.owner, empty.operator]) { await repo.usuario.delete(user.id); assert.equal(await prisma.user.findUnique({where:{id:user.id}}),null); checks++; }
  ok('Registros sin historial: diez borrados permitidos');

  // An operator may be referenced only by a movement, not by the booking header.
  const f = await fixture();
  const completed = await prisma.reservacion.create({ data: bookingData(f, 'COMPLETADA') });
  await prisma.reservacion.update({ where: { id: completed.id }, data: { operadorId: null } });
  await assert.rejects(repo.usuario.delete(f.operator.id), ConflictException); checks++;
  await prisma.user.updateMany({ where: { id: { in: [f.driver.id, f.owner.id] } }, data: { isVerified: false, createdAt: new Date(Date.now()-3600000) } });
  const expired = await prisma.user.create({ data: { email: randomUUID()+'@example.test', ci: randomUUID(), password: 'isolated-fixture-no-login', firstName:'Test',lastName:'Expired',roleId:roles.DRIVER,isVerified:false,createdAt:new Date(Date.now()-3600000) } });
  await new PrismaEmailVerificationTokenRepository(prisma).purgeExpiredUnverifiedUsers();
  assert.ok(await prisma.user.findUnique({ where: { id:f.driver.id } }));
  assert.ok(await prisma.user.findUnique({ where: { id:f.owner.id } }));
  assert.equal(await prisma.user.findUnique({ where: { id:expired.id } }), null);
  assert.ok(await snapshot(completed.id)); checks+=4;
  ok('Operador con movimientos protegido; limpieza automática conserva historial y elimina cuentas vacías expiradas');

  for (let index=0; index<10; index++) {
    const current=await fixture();
    let release, signal;
    const gate=new Promise(resolve=>{release=resolve;});
    const ready=new Promise(resolve=>{signal=resolve;});
    const inserting=prisma.$transaction(async tx=>{ const row=await tx.reservacion.create({data:bookingData(current,'COMPLETADA')}); signal(); await gate; return row; },{timeout:15000});
    await ready;
    const [kind,id]=deletions(current)[index];
    let settled=false;
    const removing=repo[kind].delete(id).then(value=>{settled=true;return {value};},error=>{settled=true;return {error};});
    try {
      await new Promise(resolve=>setTimeout(resolve,80));
      assert.equal(settled,false,'El borrado debe esperar al registro de la reserva');
    } finally { release(); }
    const row=await inserting;
    const outcome=await removing;
    assert.ok(outcome.error instanceof ConflictException);
    assert.ok(await snapshot(row.id)); checks+=2;
  }
  ok('Diez competencias entre creación y borrado: se espera la transacción y se protege el historial');
  return { checks, isolatedDatabase:true, statesTested:5, concurrentDeletionScenarios:10 };
}