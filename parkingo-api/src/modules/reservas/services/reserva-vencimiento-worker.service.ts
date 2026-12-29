import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { VencerReservasAction } from '../actions/vencer-reservas.action.js';

@Injectable()
export class ReservaVencimientoWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ReservaVencimientoWorker.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopped = false;
  constructor(private readonly action: VencerReservasAction) {}
  onApplicationBootstrap(): void {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 30_000);
    this.timer.unref();
  }
  async tick(): Promise<void> {
    if (this.stopped || this.running) return;
    this.running = this.action.execute().then(() => undefined).catch((error: unknown) => {
      this.logger.error(`Fallo al revisar reservas vencidas: ${error instanceof Error ? error.message : 'error desconocido'}`);
    });
    await this.running;
    this.running = null;
  }
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }
}
