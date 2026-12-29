import { Injectable, Logger } from '@nestjs/common';
import { ReservaVencidaRepository } from '../repositories/reserva-vencida.repository.js';
import { EspaciosRealtimeService } from '../../realtime/services/espacios-realtime.service.js';

@Injectable()
export class VencerReservasAction {
  private readonly logger = new Logger(VencerReservasAction.name);
  constructor(private readonly repository: ReservaVencidaRepository, private readonly realtime: EspaciosRealtimeService) {}
  async execute(now = new Date()): Promise<number> {
    let afterId: string | undefined;
    let count = 0;
    for (;;) {
      const ids = await this.repository.findCandidates(now, afterId);
      for (const id of ids) {
        try {
          const result = await this.repository.vencerSiCorresponde(id, now);
          if (!result) continue;
          count++;
          this.logger.log(`Reserva ${id} cancelada por vencimiento: ${result.motivo}`);
          for (const espacio of result.espacios) this.realtime.emitEspacioCambio('UPDATED', result.estacionamientoId, espacio);
        } catch (error: unknown) {
          this.logger.error(`No se pudo procesar vencimiento de ${id}: ${error instanceof Error ? error.message : 'error desconocido'}`);
        }
      }
      if (ids.length < 100) return count;
      afterId = ids[ids.length-1];
    }
  }
}
