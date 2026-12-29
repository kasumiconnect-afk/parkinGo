import { useState, useEffect } from 'react';
import { useReservationNotices } from '../../application/useReservationNotices';
import { reservationNotices } from '../../domain/reservationNotices';
export function ReservationNotices({onOpenReservation}:{onOpenReservation:()=>void}){
 const [open,setOpen]=useState(false),[now,setNow]=useState(Date.now);const query=useReservationNotices();
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[]);
 const notices=reservationNotices(query.data??[],now);
 return <div style={{position:'relative'}}><button className="icon-btn" type="button" title="Avisos de reservas" aria-expanded={open} aria-label={`Avisos de reservas (${notices.length})`} onClick={()=>setOpen(!open)}><i className="fa-regular fa-bell"/>{notices.length>0&&<span style={{fontSize:11}}>{notices.length}</span>}</button>
 {open&&<section aria-label="Avisos de reservas" style={{position:'absolute',right:0,top:'100%',width:'min(320px,85vw)',maxHeight:400,overflowY:'auto',background:'var(--bg-card)',color:'var(--text-main)',boxShadow:'0 5px 20px #0003',padding:16,zIndex:1100,borderRadius:12}}>
  <strong>Avisos de tus reservas</strong><p style={{fontSize:12}}>Estado actual; no son mensajes de correo ni avisos sin leer.</p>
  {query.isPending?<p role="status">Consultando…</p>:query.isError?<p role="alert">No se pudieron consultar los avisos. <button onClick={()=>void query.refetch()}>Reintentar</button></p>:notices.length===0?<p>No hay avisos recientes.</p>:notices.map(item=><p key={item.id}><strong style={{overflowWrap:'anywhere'}}>{item.code}</strong><br/>{item.message}</p>)}
  <button className="btn btn-primary" onClick={()=>{setOpen(false);onOpenReservation();}}>Ver mis reservas</button><button onClick={()=>setOpen(false)}>Cerrar avisos</button>
 </section>}</div>;
}
