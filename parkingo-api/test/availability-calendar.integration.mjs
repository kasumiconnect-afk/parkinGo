import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
export async function prepareCalendarFixture(p, databaseUrl) {
 const url=new URL(databaseUrl);assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'25433');assert.equal(url.pathname,'/parkingo_report_test');
 const tag=randomUUID(),password=randomUUID()+'Aa!';const hash=await bcrypt.hash(password,4);
 const roles=Object.fromEntries((await p.role.findMany()).map(r=>[r.name,r.id]));
 async function user(label,role){return p.user.create({data:{email:`calendar-${label}-${tag}@example.test`,ci:label+tag,firstName:'Calendario',lastName:label,password:hash,roleId:roles[role],status:'ACTIVE',isVerified:true}});}
 const [owner,operator,other,driver,general]=await Promise.all([user('owner','PARKING_ADMIN'),user('operator','PARKING_OPERATOR'),user('other','PARKING_ADMIN'),user('driver','DRIVER'),user('general','GENERAL_ADMIN')]);
 async function parking(person,label){const tenant=await p.tenant.create({data:{nombre:tag+label,nit:tag+label,razonSocial:tag,usuarioId:person.id}});return p.estacionamiento.create({data:{tenantId:tenant.id,nombre:'Calendario '+label,direccion:'Prueba aislada',latitud:-17.78,longitud:-63.18,estado:'APROBADO'}});}
 const park=await parking(owner,'propio'),foreign=await parking(other,'ajeno');
 await p.user.update({where:{id:operator.id},data:{estacionamientoId:park.id}});
 const levels=await Promise.all(['PB','N1'].map(codigo=>p.nivel.create({data:{estacionamientoId:park.id,codigo}})));
 const spaces=[];for(let i=0;i<10;i++)spaces.push(await p.espacio.create({data:{nivelId:levels[i<5?0:1].id,codigoEspacio:'C-'+i,estado:i===9?'MANTENIMIENTO':i===4?'OCUPADO':'DISPONIBLE'}}));
 const range={fecha:'2030-01-02',inicio:'2030-01-02T04:00:00.000Z',fin:'2030-01-03T04:00:00.000Z'};
 async function booking(index,start,end,estado='CONFIRMADA',moves=[],modalidad='HORA'){
  return p.reservacion.create({data:{codigoReserva:'CAL-'+randomUUID(),qrToken:'fixture-not-exposed',estado,modalidad,total:10,estacionamientoId:park.id,clienteId:driver.id,operadorId:operator.id,detalles:{create:{espacioId:spaces[index].id,inicioReserva:new Date(start),finReserva:new Date(end),estado:estado==='CANCELADA'?'CANCELADO':'ACTIVO',precioUnitarioAplicado:10,subtotal:10,movimientos:{create:moves.map(([tipoMovimiento,fechaHora])=>({tipoMovimiento,fechaHora:new Date(fechaHora),operadorId:operator.id}))}}}}});
 }
 const rows=[];
 rows.push(await booking(0,'2030-01-02T03:00:00Z','2030-01-02T05:00:00Z'));
 rows.push(await booking(1,range.fin,'2030-01-03T06:00:00Z'));
 rows.push(await booking(2,'2030-01-02T02:00:00Z',range.inicio));
 rows.push(await booking(3,'2030-01-01T10:00:00Z','2030-01-04T10:00:00Z','CONFIRMADA',[],'DIA'));
 rows.push(await booking(4,'2029-12-27T12:00:00Z','2029-12-27T13:00:00Z','EN_CURSO',[['ENTRADA','2029-12-27T12:10:00Z']]));
 rows.push(await booking(5,'2029-12-27T12:00:00Z','2029-12-27T13:00:00Z','COMPLETADA',[['ENTRADA','2029-12-27T12:10:00Z'],['SALIDA','2029-12-27T14:00:00Z']]));
 rows.push(await booking(6,'2030-01-02T12:00:00Z','2030-01-02T16:00:00Z','COMPLETADA',[['ENTRADA','2030-01-02T12:00:00Z'],['SALIDA','2030-01-02T13:00:00Z']]));
 rows.push(await booking(7,'2030-01-02T12:00:00Z','2030-01-02T14:00:00Z','CANCELADA'));
 return {owner,operator,other,driver,general,password,park,foreign,spaces,rows,range};
}
export async function verifyCalendarApi(p,api,f){
 let checks=0;const passed=[];const ok=label=>{passed.push(label);console.log('OK: '+label);};
 async function call(path,token){const r=await fetch(api+path,{headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(10000)});return{status:r.status,data:await r.json()};}
 const sessions={};for(const key of ['owner','operator','other','driver','general']){
  const r=await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f[key].email,password:f.password})});const body=await r.json();assert.equal(r.status,200,JSON.stringify(body));sessions[key]=body.data.token;
 }
 const endpoint='/reservas/estacionamiento/'+f.park.id+'/disponibilidad';
 const path=endpoint+'?fecha='+f.range.fecha;
 assert.equal((await call(path)).status,401);checks++;
 for(const key of ['driver','general','other']){assert.equal((await call(path,sessions[key])).status,403);checks++;}
 assert.equal((await call('/reservas/estacionamiento/'+f.foreign.id+'/disponibilidad?fecha='+f.range.fecha,sessions.operator)).status,403);checks++;
 ok('Autenticación, aislamiento por propietario y restricción del operador a su parqueo');
 const before=await p.reservacion.findMany({where:{estacionamientoId:f.park.id},orderBy:{id:'asc'},include:{detalles:{include:{movimientos:true}},pagos:true}});
 const result=await call(path,sessions.owner);assert.equal(result.status,200);const data=result.data;
 assert.equal(data.fecha,f.range.fecha);assert.equal(data.inicio,f.range.inicio);assert.equal(data.fin,f.range.fin);assert.equal(data.plazas.length,10);checks+=5;
 const byCode=Object.fromEntries(data.plazas.map(row=>[row.codigo,row]));
 assert.equal(byCode['C-0'].intervalos.length,1);assert.equal(byCode['C-1'].intervalos.length,0);assert.equal(byCode['C-2'].intervalos.length,0);assert.equal(byCode['C-3'].intervalos[0].modalidad,'DIA');checks+=4;
 assert.equal(byCode['C-4'].intervalos[0].reservaId,f.rows[4].id);assert.equal(byCode['C-4'].intervalos[0].salidaReal,null);assert.equal(byCode['C-5'].intervalos.length,0);checks+=3;
 assert.equal(byCode['C-6'].intervalos[0].salidaReal,'2030-01-02T13:00:00.000Z');assert.equal(byCode['C-7'].intervalos[0].estadoDetalle,'CANCELADO');assert.equal(byCode['C-8'].intervalos.length,0);assert.equal(byCode['C-9'].estadoActual,'MANTENIMIENTO');checks+=4;
 assert.equal(JSON.stringify(data).includes('qrToken'),false);assert.equal(JSON.stringify(data).includes('password'),false);assert.equal(JSON.stringify(data).includes(f.driver.email),false);checks+=3;
 assert.equal((await call(path,sessions.operator)).status,200);checks++;
 ok('Diez plazas, límites de medianoche, estadías diarias, retraso antiguo, salida real, cancelación y ausencia de secretos');
 for(const query of ['','?fecha=2030-02-30','?fecha=2030-13-01','?fecha=ayer','?fecha=2030-01-02T10:00:00Z']){assert.equal((await call(endpoint+query,sessions.owner)).status,400);checks++;}
 assert.equal((await call('/reservas/estacionamiento/no-es-uuid/disponibilidad?fecha='+f.range.fecha,sessions.owner)).status,400);checks++;
 ok('Fechas inexistentes, formatos incorrectos y UUID inválidos rechazados');
 await p.user.update({where:{id:f.operator.id},data:{estacionamientoId:f.foreign.id}});
 assert.equal((await call(path,sessions.operator)).status,403);assert.equal((await call('/reservas/estacionamiento/'+f.foreign.id+'/disponibilidad?fecha='+f.range.fecha,sessions.operator)).status,200);checks+=2;
 const after=await p.reservacion.findMany({where:{estacionamientoId:f.park.id},orderBy:{id:'asc'},include:{detalles:{include:{movimientos:true}},pagos:true}});
 assert.deepEqual(after,before);checks++;
 ok('Reasignación de operador aplicada con la misma sesión; las consultas no alteraron reservas, pagos ni movimientos');
 return{checks,passed,isolatedDatabase:true,externalEmailsSent:false};
}