import type { CatalogoPublicoResponseDto } from '../dto/catalogo-publico-response.dto.js';
import type { EstacionamientoCatalogoRecord } from '../repositories/estacionamiento.repository.js';

export class CatalogoPublicoMapper {
  static toResponseDto(record: EstacionamientoCatalogoRecord): CatalogoPublicoResponseDto {
    const espacios = record.niveles.flatMap((nivel) => nivel.espacios);
    // Lista explicita de campos publicos: nunca devolver el registro completo.
    return {
      id: record.id, nombre: record.nombre, direccion: record.direccion,
      latitud: record.latitud, longitud: record.longitud,
      fotos: record.fotos.map((foto) => foto.url),
      totalEspacios: espacios.length,
      espaciosDisponibles: espacios.filter((espacio) => espacio.estado === 'DISPONIBLE').length,
      horarios: record.horarios.map(({ horario }) => ({
        dia: horario.dia, horaInicio: horario.horaInicio, horaCierre: horario.horaCierre,
      })),
      tarifas: record.tarifas.filter((tarifa) => tarifa.estado === 'ACTIVO').map((tarifa) => ({
        modalidad: tarifa.modalidad, monto: tarifa.monto,
      })),
    };
  }
}
