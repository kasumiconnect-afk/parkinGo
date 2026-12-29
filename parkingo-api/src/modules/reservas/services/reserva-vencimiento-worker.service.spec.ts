import { describe, expect, it, vi } from 'vitest';
import { ReservaVencimientoWorker } from './reserva-vencimiento-worker.service.js';
import { VencerReservasAction } from '../actions/vencer-reservas.action.js';
import { ReservaVencidaRepository } from '../repositories/reserva-vencida.repository.js';
import { EspaciosRealtimeService } from '../../realtime/services/espacios-realtime.service.js';

describe('Worker de vencimiento',()=>{
  it('no superpone ejecuciones y no vuelve a ejecutar después del cierre',async()=>{
    let finish!:()=>void;const pending=new Promise<void>(resolve=>{finish=resolve;});
    const execute=vi.fn().mockImplementation(()=>pending);
    const worker=new ReservaVencimientoWorker({execute} as unknown as VencerReservasAction);
    const first=worker.tick();await worker.tick();expect(execute).toHaveBeenCalledOnce();finish();await first;
    await worker.onModuleDestroy();await worker.tick();expect(execute).toHaveBeenCalledOnce();
  });
  it('un error temporal no detiene las siguientes revisiones',async()=>{
    const execute=vi.fn().mockRejectedValueOnce(new Error('DB sin conexión')).mockResolvedValue(0);
    const worker=new ReservaVencimientoWorker({execute} as unknown as VencerReservasAction);
    await worker.tick();await worker.tick();expect(execute).toHaveBeenCalledTimes(2);await worker.onModuleDestroy();
  });
  it('notifica cambios solo después de vencer y continúa ante un fallo individual',async()=>{
    const repository={findCandidates:vi.fn().mockResolvedValue(['one','two','three']),vencerSiCorresponde:vi.fn().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('Conflicto')).mockResolvedValueOnce({id:'three',estacionamientoId:'parking',motivo:'SIN_LLEGADA',espacios:[{id:'space',estado:'DISPONIBLE'}]})};
    const realtime={emitEspacioCambio:vi.fn()};
    const action=new VencerReservasAction(repository as unknown as ReservaVencidaRepository,realtime as unknown as EspaciosRealtimeService);
    expect(await action.execute()).toBe(1);expect(realtime.emitEspacioCambio).toHaveBeenCalledOnce();
  });
});
