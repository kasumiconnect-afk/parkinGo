import { describe, expect, it, vi } from 'vitest';
import { PrismaReservaVencidaRepository } from './prisma-reserva-vencida.repository.js';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { ReservaVencimientoPolicy } from '../domain/reserva-vencimiento.policy.js';

const now=new Date('2026-12-15T15:30:00Z');
function setup(estado='PENDIENTE_PAGO',spaceState='RESERVADO') {
  const actual={id:'reservation',estacionamientoId:'parking',estado,fechaCreacion:new Date('2026-12-15T12:00:00Z'),pagos:[{estado:'PENDIENTE',metodoPago:'EFECTIVO'}],detalles:[{id:'detail',espacioId:'space',inicioReserva:new Date('2026-12-15T14:00:00Z'),finReserva:new Date('2026-12-15T15:00:00Z'),movimientos:[] as Array<{tipoMovimiento:string}>}]};
  const space={id:'space',estado:spaceState,codigoEspacio:'A1',tipo:'AUTO',modalidad:'HORA',nivelId:'level',nivel:{codigo:'PB'}};
  const tx={
    $queryRaw:vi.fn().mockResolvedValue([]),
    reservacion:{findUnique:vi.fn().mockResolvedValue(actual),update:vi.fn().mockResolvedValue({})},
    detalleReservacion:{updateMany:vi.fn().mockResolvedValue({count:1}),findMany:vi.fn().mockResolvedValue([] as Array<{movimientos:Array<{tipoMovimiento:string}>}>)},
    pago:{updateMany:vi.fn().mockResolvedValue({count:1})},
    espacio:{findUnique:vi.fn().mockResolvedValue(space),update:vi.fn().mockImplementation(async({data}:{data:{estado:string}})=>({...space,...data}))},
  };
  const prisma={$transaction:(fn:(value:typeof tx)=>Promise<unknown>)=>fn(tx)};
  return {actual,tx,repository:new PrismaReservaVencidaRepository(prisma as unknown as PrismaService,new ReservaVencimientoPolicy())};
}
describe('Vencimiento transaccional de reservas',()=>{
  it('cancela boleta/detalles, marca solo pagos pendientes como fallidos y libera la plaza',async()=>{
    const {tx,repository}=setup();const result=await repository.vencerSiCorresponde('reservation',now);
    expect(tx.reservacion.update).toHaveBeenCalledWith({where:{id:'reservation'},data:{estado:'CANCELADA'}});
    expect(tx.pago.updateMany).toHaveBeenCalledWith({where:{reservacionId:'reservation',estado:'PENDIENTE'},data:{estado:'FALLIDO'}});
    expect(result?.espacios[0].estado).toBe('DISPONIBLE');
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  });
  it.each(['EN_CURSO','COMPLETADA','CANCELADA'])('revalida y no modifica una reserva %s',async estado=>{
    const {tx,repository}=setup(estado);expect(await repository.vencerSiCorresponde('reservation',now)).toBeNull();expect(tx.reservacion.update).not.toHaveBeenCalled();
  });
  it('revalida entradas antes de cancelar',async()=>{
    const {actual,tx,repository}=setup();actual.detalles[0].movimientos.push({tipoMovimiento:'ENTRADA'});
    expect(await repository.vencerSiCorresponde('reservation',now)).toBeNull();expect(tx.espacio.update).not.toHaveBeenCalled();
  });
  it.each(['OCUPADO','MANTENIMIENTO'])('conserva el estado físico %s',async estado=>{
    const {tx,repository}=setup('PENDIENTE_PAGO',estado);const result=await repository.vencerSiCorresponde('reservation',now);
    expect(result?.espacios).toEqual([]);expect(tx.espacio.update).not.toHaveBeenCalled();
  });
  it('no libera la plaza comprometida en otra reserva activa',async()=>{
    const {tx,repository}=setup();tx.detalleReservacion.findMany.mockResolvedValue([{movimientos:[]}]);
    expect((await repository.vencerSiCorresponde('reservation',now))?.espacios).toEqual([]);expect(tx.espacio.update).not.toHaveBeenCalled();
  });
  it('respeta una entrada registrada en otra boleta',async()=>{
    const {tx,repository}=setup();tx.detalleReservacion.findMany.mockResolvedValue([{movimientos:[{tipoMovimiento:'ENTRADA'}]}]);
    expect((await repository.vencerSiCorresponde('reservation',now))?.espacios[0].estado).toBe('OCUPADO');
  });
});
