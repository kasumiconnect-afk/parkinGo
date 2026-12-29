import { BadRequestException } from '@nestjs/common';

export type ModalidadReserva = 'HORA' | 'DIA';

export class ReservaTarifaPolicy {
  static modalidad(value: string = 'HORA'): ModalidadReserva {
    if (value !== 'HORA' && value !== 'DIA')
      throw new BadRequestException(
        'Solo se admiten reservas por hora o por día.',
      );
    return value;
  }
  static seleccionar<
    T extends { id: string; modalidad: string; monto: number; estado?: string },
  >(tarifas: T[], modalidad: ModalidadReserva): T {
    const tarifa = tarifas.find(
      (item) =>
        item.modalidad === modalidad &&
        (item.estado === undefined || item.estado === 'ACTIVO'),
    );
    if (!tarifa || !Number.isFinite(tarifa.monto) || tarifa.monto < 0)
      throw new BadRequestException(
        `El parqueo no tiene una tarifa ${modalidad === 'DIA' ? 'diaria' : 'por hora'} vigente.`,
      );
    return tarifa;
  }
  static duracion(horas: number, modalidad: ModalidadReserva): number {
    if (!Number.isFinite(horas) || horas <= 0)
      throw new BadRequestException('La duración debe ser mayor a cero.');
    if (modalidad === 'DIA') {
      if (!Number.isSafeInteger(horas / 24))
        throw new BadRequestException(
          'La reserva por día debe contener días completos de 24 horas.',
        );
      return horas;
    }
    return Math.max(0.5, Math.ceil(horas * 10) / 10);
  }
}
