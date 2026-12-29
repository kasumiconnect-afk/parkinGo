import { useEffect,useState } from 'react';
import type { BoletaReserva } from '../../../driver/domain/DriverBooking';
import { hasOverstay } from '../../domain/reservationNotices';
export function ReservationOverstayNotice({reserva}:{reserva:BoletaReserva}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{if(reserva.estado!=='EN_CURSO')return;const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[reserva.estado]);
 return hasOverstay(reserva,now)?<p role="status" style={{color:'#92400E',fontSize:13}}>Estadía excedida: revisa la salida con el conductor. No se generó un cobro adicional automático.</p>:null;
}
