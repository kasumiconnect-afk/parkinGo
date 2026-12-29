import {
  ReservableComponent,
  DesgloseEspacioDto,
} from './reservable.component.js';
import { ReservaTarifaPolicy, type ModalidadReserva } from '../reserva-tarifa.policy.js';

/**
 * ConcreteComponent (GoF Decorator Pattern)
 * Representa el espacio de parqueo seleccionado en su intervalo temporal con su tarifa base.
 */
export class EspacioReservadoComponent implements ReservableComponent {
  private readonly precioBaseCalculado: number;

  constructor(
    public readonly espacioId: string,
    public readonly codigoEspacio: string,
    public readonly precioBaseUnitario: number,
    public readonly duracionHoras: number,
    public readonly modalidad: ModalidadReserva = 'HORA',
  ) {
    if (!Number.isFinite(precioBaseUnitario) || precioBaseUnitario < 0) {
      throw new Error(`La tarifa base no puede ser negativa (${precioBaseUnitario})`);
    }
    if (duracionHoras <= 0) {
      throw new Error(`La duración de la reserva debe ser mayor a 0 horas (${duracionHoras})`);
    }
    // Redondeo explícito a 2 decimales para precisión monetaria
    const horas = ReservaTarifaPolicy.duracion(duracionHoras, modalidad);
    this.duracionHoras = horas;
    const unidades = modalidad === 'DIA' ? horas / 24 : horas;
    this.precioBaseCalculado = Math.round(precioBaseUnitario * unidades * 100) / 100;
    if (!Number.isSafeInteger(Math.round(this.precioBaseCalculado * 100))) throw new Error('Importe fuera del rango permitido.');
  }

  calcularPrecio(): number {
    return this.precioBaseCalculado;
  }

  obtenerDesglose(): DesgloseEspacioDto {
    return {
      espacioId: this.espacioId,
      codigoEspacio: this.codigoEspacio,
      precioBaseUnitario: this.precioBaseUnitario,
      duracionHoras: this.duracionHoras,
      modalidad: this.modalidad,
      cantidadUnidades: this.modalidad === 'DIA' ? this.duracionHoras / 24 : this.duracionHoras,
      subtotalBaseEspacio: this.precioBaseCalculado,
      serviciosExtras: [],
      subtotalTotalEspacio: this.precioBaseCalculado,
    };
  }
}
