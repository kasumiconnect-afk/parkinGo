import type { BoletaReserva } from '../../driver/domain/DriverBooking';
export function hasOverstay(reserva:BoletaReserva,now=Date.now()):boolean {
 return reserva.estado==='EN_CURSO'&&reserva.detalles.some(detail=>{
   const movimientos=detail.movimientos??[];
   return Date.parse(detail.finReserva)<now&&movimientos.some(m=>m.tipoMovimiento==='ENTRADA')&&!movimientos.some(m=>m.tipoMovimiento==='SALIDA');
 });
}
export function reservationNotices(rows:BoletaReserva[],now=Date.now()){
 return rows.filter(row=>hasOverstay(row,now)||Date.parse(row.fechaCreacion)>=now-86400000||row.detalles.some(detail=>Date.parse(detail.finReserva)>=now-86400000)).sort((a,b)=>Date.parse(b.fechaCreacion)-Date.parse(a.fechaCreacion)).slice(0,10).map(row=>({id:row.id,code:row.codigoReserva,message:hasOverstay(row,now)?'El período reservado terminó. Consulta al operador; no hay cobro adicional automático.':row.estado==='PENDIENTE_PAGO'?'Pago pendiente. Revisa tu boleta y el plazo disponible.':row.estado==='CONFIRMADA'?'Pago confirmado. Tu ticket de acceso está disponible.':row.estado==='EN_CURSO'?'Estadía en curso. Revisa la hora de finalización de tu boleta.':row.estado==='CANCELADA'?'Reserva cancelada. No realices pagos para esta boleta.':'Estadía finalizada.'}));
}
