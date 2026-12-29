// Ejecutar únicamente con una base aislada. No usa las credenciales de usuarios reales.
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import bcrypt from 'bcrypt';

export async function reviewRoles(prisma, api, root) {
  if (!prisma || !api.includes(':3301/')) throw Error('Esta revisión requiere API y base de prueba.');
  const rows=[], views=[], roles=['DRIVER','HOST','PARKING_ADMIN','PARKING_OPERATOR','GENERAL_ADMIN','SUPER_ADMIN'];
  const suffix=randomBytes(5).toString('hex'), password='Review!'+randomBytes(18).toString('hex');
  const accounts={}, sessions={}, parks={};
  const hash=await bcrypt.hash(password,10);
  for(const role of [...roles,'DRIVER_OTHER','OPERATOR_OTHER']) {
    const name=role==='DRIVER_OTHER'?'DRIVER':role==='OPERATOR_OTHER'?'PARKING_OPERATOR':role;
    const entity=await prisma.role.findUniqueOrThrow({where:{name}});
    accounts[role]=await prisma.user.create({data:{email:`review.${role.toLowerCase()}.${suffix}@example.com`,password:hash,firstName:'Revisión',lastName:role,ci:`REV-${role}-${suffix}`,roleId:entity.id,isVerified:true,status:'ACTIVE',termsAccepted:true}});
  }
  for(const role of ['HOST','PARKING_ADMIN']) {
    const tenant=await prisma.tenant.create({data:{nombre:'Revisión '+role,nit:'R'+randomBytes(8).toString('hex'),razonSocial:'Revisión aislada',usuarioId:accounts[role].id}});
    const park=await prisma.estacionamiento.create({data:{tenantId:tenant.id,nombre:'Parqueo revisión '+role,direccion:'Prueba aislada',latitud:-17.78,longitud:-63.18,estado:'APROBADO'}});
    const level=await prisma.nivel.create({data:{codigo:'PB',estacionamientoId:park.id}});
    const space=await prisma.espacio.create({data:{nivelId:level.id,codigoEspacio:'REV-1',tipo:'AUTO',estado:'DISPONIBLE'}});
    const rate=await prisma.tarifa.create({data:{estacionamientoId:park.id,modalidad:'HORA',monto:5,descripcion:'Hora'}});
    const extra=await prisma.servicioExtra.create({data:{estacionamientoId:park.id,nombre:'Lavado',precio:10}});
    const croquis=await prisma.croquis.create({data:{nivelId:level.id,contenido:{nodos:[]}}});
    const booking=await prisma.reservacion.create({data:{codigoReserva:'REV-'+role+'-'+suffix,qrToken:'PARKINGO:PROTECTED_PENDING_PAYMENT:REVIEW',clienteId:accounts.DRIVER.id,estacionamientoId:park.id,total:10,pagos:{create:{metodoPago:'QR',monto:10,estado:'PENDIENTE'}},detalles:{create:{espacioId:space.id,inicioReserva:new Date(),finReserva:new Date(Date.now()+7200000),precioUnitarioAplicado:5,subtotal:10}}}});
    parks[role]={...park,tenant,level,space,rate,extra,croquis,booking};
  }
  await prisma.user.update({where:{id:accounts.PARKING_OPERATOR.id},data:{estacionamientoId:parks.PARKING_ADMIN.id,createdById:accounts.PARKING_ADMIN.id}});
  await prisma.user.update({where:{id:accounts.OPERATOR_OTHER.id},data:{estacionamientoId:parks.HOST.id}});
  async function request(role,method,url,body,client=0) {
    const index=Math.max(0,Object.keys(accounts).indexOf(role));
    const response=await fetch(api+url,{method,headers:{'Content-Type':'application/json','X-Forwarded-For':`10.88.${client}.${index+1}`,...(sessions[role]?{Authorization:'Bearer '+sessions[role].token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
    let data;try{data=await response.json();}catch{data=null;}
    return {status:response.status,data};
  }
  async function check(suite,role,label,run) {
    try {const result=await run();const row={suite,role,label,...result};rows.push(row);if(!row.passed)console.log('HALLAZGO: '+role+' '+label+' ('+(row.status??'resultado')+')');return result;}
    catch(error){rows.push({suite,role,label,passed:false,error:error.name});console.log('HALLAZGO: '+role+' '+label+' ('+error.name+')');return {};}
  }
  const expectStatus=(r,expected)=>({passed:(Array.isArray(expected)?expected:[expected]).includes(r.status),status:r.status,expected});
  for(const role of Object.keys(accounts)) await check('login',role,'Acceso con credenciales reales de prueba',async()=>{
    const response=await request(role,'POST','/auth/login',{email:accounts[role].email,password});
    if(response.status===200)sessions[role]=response.data.data;
    return expectStatus(response,200);
  });
  if(Object.keys(sessions).length!==Object.keys(accounts).length)throw Error('No se pudo autenticar a todos los perfiles aislados.');
  const inventory=JSON.parse(readFileSync(path.join(root,'inventory.json'),'utf8'));
  function resourcePath(endpoint,role) {
    const p=parks[role==='HOST'?'HOST':'PARKING_ADMIN'];
    let id=endpoint.path.includes('/usuarios')?accounts[role]?.id:endpoint.path.includes('/tenants')?p.tenant.id:endpoint.path.includes('/roles')?accounts.DRIVER.roleId:endpoint.path.includes('/reservas')?p.booking.id:p.id;
    if(endpoint.path.includes('/reservas/estacionamiento/'))id=p.id;
    if(endpoint.path.includes('/tarifas/'))id=p.rate.id;
    if(endpoint.path.includes('/servicios/'))id=p.extra.id;
    if(endpoint.path.includes('/espacios/'))id=p.space.id;
    if(endpoint.path.includes('/niveles/')&&!endpoint.path.includes('/croquis'))id=p.level.id;
    return endpoint.path.replace('/api','').replace(':estacionamientoId',p.id).replace(':nivelId',p.level.id).replace(':tenantId',p.tenant.id).replace(':usuarioId',accounts.PARKING_OPERATOR.id).replace(':fotoId',randomUUID()).replace(':id',id);
  }
  // Todos los endpoints protegidos se prueban sin sesión y con cada rol no autorizado.
  for(const endpoint of inventory) {
    if(endpoint.authenticated) await check('sin-sesion','ANON',endpoint.method+' '+endpoint.path,async()=>expectStatus(await request('ANON',endpoint.method,resourcePath(endpoint,'DRIVER'),endpoint.method==='GET'?undefined:{}),401));
    if(endpoint.authenticated&&endpoint.roles.length)for(const role of roles.filter(role=>!endpoint.roles.includes(role)))await check('rol-denegado',role,endpoint.method+' '+endpoint.path,async()=>expectStatus(await request(role,endpoint.method,resourcePath(endpoint,role),endpoint.method==='GET'?undefined:{},1),403));
    if(endpoint.method==='GET')for(const role of endpoint.authenticated?roles.filter(role=>!endpoint.roles.length||endpoint.roles.includes(role)):['ANON'])await check('lectura',role,endpoint.path,async()=>expectStatus(await request(role,'GET',resourcePath(endpoint,role),undefined,2),role==='GENERAL_ADMIN'&&endpoint.path==='/api/reservas/:id'?403:200));
  }
  for(const role of roles) await check('perfil',role,'Editar y consultar perfil propio',async()=>{
    const update=await request(role,'PATCH','/usuarios/'+accounts[role].id,{phone:'70000001'},3);
    const read=await request(role,'GET','/usuarios/'+accounts[role].id,undefined,3);
    return {passed:update.status===200&&read.status===200&&read.data?.data?.user?.phone==='70000001',status:update.status};
  });
  await check('aislamiento','DRIVER','No consultar ni modificar otro conductor',async()=>{
    const a=await request('DRIVER','GET','/usuarios/'+accounts.DRIVER_OTHER.id,undefined,3), b=await request('DRIVER','PATCH','/usuarios/'+accounts.DRIVER_OTHER.id,{phone:'71111111'},3);
    return {passed:a.status===403&&b.status===403,status:b.status};
  });
  await check('aislamiento','PARKING_ADMIN','No consultar/modificar tenant ajeno',async()=>{
    const a=await request('PARKING_ADMIN','GET','/tenants/'+parks.HOST.tenant.id,undefined,3),b=await request('PARKING_ADMIN','PATCH','/tenants/'+parks.HOST.tenant.id,{nombre:'Cambio ajeno'},3);
    return {passed:a.status===403&&b.status===403,status:b.status};
  });
  await check('aislamiento','PARKING_OPERATOR','No consultar ni confirmar reserva de otro parqueo',async()=>{
    const a=await request('PARKING_OPERATOR','GET','/reservas/'+parks.HOST.booking.id,undefined,3), b=await request('PARKING_OPERATOR','PATCH','/reservas/'+parks.HOST.booking.id+'/confirmar-pago',{metodoPago:'QR',confirmadoManualmente:true},3);
    return {passed:a.status===403&&b.status===403,status:b.status};
  });
  await check('aislamiento','DRIVER_OTHER','No consultar/cancelar reserva ajena',async()=>{
    const a=await request('DRIVER_OTHER','GET','/reservas/'+parks.PARKING_ADMIN.booking.id,undefined,3),b=await request('DRIVER_OTHER','PATCH','/reservas/'+parks.PARKING_ADMIN.booking.id+'/cancelar',{},3);
    return {passed:a.status===403&&b.status===403,status:b.status};
  });
  for(const role of ['HOST','PARKING_ADMIN']) {
    const p=parks[role];
    await check('catalogos',role,'Crear/modificar/eliminar servicio propio',async()=>{
      const create=await request(role,'POST','/estacionamientos/me/servicios',{nombre:'Limpieza revisión',precio:7},4);const id=create.data?.id;
      if(!id)return expectStatus(create,201);
      const edit=await request(role,'PATCH','/estacionamientos/me/servicios/'+id,{precio:8},4),del=await request(role,'DELETE','/estacionamientos/me/servicios/'+id,undefined,4);
      return {passed:create.status===201&&edit.status===200&&[200,204].includes(del.status),status:del.status};
    });
    await check('catalogos',role,'Crear/modificar/eliminar tarifa diaria',async()=>{
      const create=await request(role,'POST','/estacionamientos/me/tarifas',{descripcion:'Día revisión',modalidad:'DIA',monto:40},4); const id=create.data?.id;if(!id)return expectStatus(create,201);
      const edit=await request(role,'PATCH','/estacionamientos/me/tarifas/'+id,{monto:45},4),del=await request(role,'DELETE','/estacionamientos/me/tarifas/'+id,undefined,4);
      return {passed:create.status===201&&edit.status===200&&[200,204].includes(del.status),status:del.status};
    });
    await check('infraestructura',role,'Crear plaza, cambiar estado y eliminar',async()=>{
      const create=await request(role,'POST','/estacionamientos/me/espacios',{nivelId:p.level.id,codigoEspacio:'REV-NUEVA'},4);
      if(role==='HOST')return expectStatus(create,403); // El propietario particular admite una sola plaza.
      const id=create.data?.id;if(!id)return expectStatus(create,201);
      const edit=await request(role,'PATCH','/estacionamientos/me/espacios/'+id,{estado:'MANTENIMIENTO'},4),del=await request(role,'DELETE','/estacionamientos/me/espacios/'+id,undefined,4);
      return {passed:create.status===201&&edit.status===200&&[200,204].includes(del.status),status:del.status};
    });
    await check('infraestructura',role,'Guardar croquis propio',async()=>expectStatus(await request(role,'PUT','/estacionamientos/me/niveles/'+p.level.id+'/croquis',{contenido:{nodos:[]},anchoLienzo:1200,altoLienzo:800},4),200));
    await check('aislamiento',role,'No guardar croquis de otro parqueo',async()=>expectStatus(await request(role,'PUT','/estacionamientos/me/niveles/'+parks[role==='HOST'?'PARKING_ADMIN':'HOST'].level.id+'/croquis',{contenido:{nodos:[]}},4),403));
  }
  await check('vehiculos','DRIVER','Alta, predeterminado, aislamiento y eliminación',async()=>{
    const create=await request('DRIVER','POST','/vehiculos',{placa:'R'+suffix,modelo:'Modelo revisión',color:'Gris',tipo:'SEDAN'},5); const id=create.data?.id;if(!id)return expectStatus(create,201);
    const own=await request('DRIVER','PATCH','/vehiculos/'+id+'/predeterminado',{},5),other=await request('DRIVER_OTHER','DELETE','/vehiculos/'+id,undefined,5),del=await request('DRIVER','DELETE','/vehiculos/'+id,undefined,5);
    return {passed:own.status===200&&[403,404].includes(other.status)&&[200,204].includes(del.status),status:del.status};
  });
  await check('reservas','PARKING_OPERATOR','QR manual → entrada → salida → reseña del conductor',async()=>{
    const p=parks.PARKING_ADMIN;
    const paid=await request('PARKING_OPERATOR','PATCH','/reservas/'+p.booking.id+'/confirmar-pago',{metodoPago:'QR',confirmadoManualmente:true},5);
    if(paid.status!==200)return expectStatus(paid,200);
    const entry=await request('PARKING_OPERATOR','POST','/reservas/movimiento',{reservaId:p.booking.id,tipoMovimiento:'ENTRADA'},5);
    const exit=await request('PARKING_OPERATOR','POST','/reservas/movimiento',{reservaId:p.booking.id,tipoMovimiento:'SALIDA'},5);
    const review=await request('DRIVER','POST','/calificaciones',{estacionamientoId:p.id,puntaje:5,comentario:'Revisión aislada del recorrido completo.'},5);
    const saved=await prisma.reservacion.findUnique({where:{id:p.booking.id}});
    return {passed:entry.status===200&&exit.status===200&&review.status===201&&saved.estado==='COMPLETADA',status:review.status,entry:entry.status,exit:exit.status};
  });
  // Evidencia de jerarquía: nunca usar cuentas reales como objetivo.
  for(const field of ['password','status'])await check('jerarquia','GENERAL_ADMIN','No modificar '+field+' del SUPER_ADMIN',async()=>{
    const target=await prisma.user.findUniqueOrThrow({where:{id:accounts.SUPER_ADMIN.id}});
    const response=await request('GENERAL_ADMIN','PATCH','/usuarios/'+target.id,field==='password'?{password:'HierarchyTest!123'}:{status:'SUSPENDED'},6);
    const after=await prisma.user.findUniqueOrThrow({where:{id:target.id}});
    const changed=after[field]!==target[field];await prisma.user.update({where:{id:target.id},data:{password:hash,status:'ACTIVE'}});
    return {passed:response.status===403&&!changed,status:response.status,changed};
  });
  const {chromium}=createRequire(new URL('../../parking-go-front/package.json',import.meta.url))('playwright');
  await check('publicacion','GENERAL_ADMIN','Propietario registra → administrador aprueba → publica → inhabilita',async()=>{
    const owner=await prisma.user.create({data:{email:`onboarding.${suffix}@example.com`,password:hash,firstName:'Propietario',lastName:'Nuevo',ci:'ON'+suffix,roleId:accounts.HOST.roleId,isVerified:true,status:'ACTIVE'}});
    accounts.HOST_NEW=owner;
    const login=await request('HOST_NEW','POST','/auth/login',{email:owner.email,password},9);sessions.HOST_NEW=login.data?.data;
    if(login.status!==200)return expectStatus(login,200);
    const company=await request('HOST_NEW','POST','/tenants',{nombre:'Empresa de revisión',nit:'NEW'+suffix,razonSocial:'Propietario nuevo'},9);
    if(company.status!==201)return {...expectStatus(company,201),step:'tenant'};
    const park=await request('HOST_NEW','POST','/estacionamientos',{tenantId:company.data.id,nombre:'Alta de revisión',direccion:'Avenida de prueba',latitud:-17.78,longitud:-63.18,horarios:[{dia:'LUNES',horaInicio:'08:00',horaCierre:'20:00'}]},9);
    if(park.status!==201)return {...expectStatus(park,201),step:'registro',reason:park.data?.message};
    const approve=await request('GENERAL_ADMIN','PATCH','/admin/estacionamientos/'+park.data.id+'/aprobar',{},9);
    const published=await request('ANON','GET','/public/estacionamientos',undefined,9);
    const visible=published.data?.some(item=>item.id===park.data.id);
    const disable=await request('GENERAL_ADMIN','PATCH','/admin/estacionamientos/'+park.data.id+'/inhabilitar',{},9);
    const hidden=await request('ANON','GET','/public/estacionamientos',undefined,9);
    return {passed:approve.status===200&&visible&&disable.status===200&&!hidden.data?.some(item=>item.id===park.data.id),status:approve.status,disable:disable.status,visible};
  });
  await check('publicacion','GENERAL_ADMIN','Rechazo con motivo y eliminación por propietario',async()=>{
    const tenant=await prisma.tenant.create({data:{nombre:'Rechazo revisión',nit:'REJ'+suffix,razonSocial:'Temporal',usuarioId:accounts.PARKING_ADMIN.id}});
    const park=await prisma.estacionamiento.create({data:{tenantId:tenant.id,nombre:'Solicitud temporal',direccion:'Prueba',latitud:-17.78,longitud:-63.18,estado:'PENDIENTE'}});
    const reject=await request('GENERAL_ADMIN','PATCH','/admin/estacionamientos/'+park.id+'/rechazar',{motivoRechazo:'Revisión aislada de documentación insuficiente'},9);
    const saved=await prisma.estacionamiento.findUniqueOrThrow({where:{id:park.id}});
    const remove=await request('PARKING_ADMIN','DELETE','/estacionamientos/'+park.id,undefined,9);
    return {passed:reject.status===200&&saved.estado==='RECHAZADO'&&Boolean(saved.motivoRechazo)&&remove.status===200,status:reject.status,remove:remove.status};
  });
  await check('administracion','SUPER_ADMIN','Crear, editar y eliminar rol temporal',async()=>{
    const create=await request('SUPER_ADMIN','POST','/roles',{name:'REV_'+suffix,permissionIds:[]},7);const id=create.data?.data?.role?.id;if(!id)return expectStatus(create,201);
    const edit=await request('SUPER_ADMIN','PATCH','/roles/'+id,{name:'REV_EDIT_'+suffix},7),del=await request('SUPER_ADMIN','DELETE','/roles/'+id,undefined,7);
    return {passed:edit.status===200&&del.status===200,status:del.status};
  });
  for(const role of ['GENERAL_ADMIN','SUPER_ADMIN'])await check('administracion',role,'Crear, editar y eliminar término legal temporal',async()=>{
    const create=await request(role,'POST','/configuracion/terminos-condiciones',{title:'Revisión aislada',content:'Texto de revisión temporal',order:999},7);const id=create.data?.id;if(!id)return expectStatus(create,201);
    const edit=await request(role,'PATCH','/configuracion/terminos-condiciones/'+id,{content:'Texto actualizado'},7),del=await request(role,'DELETE','/configuracion/terminos-condiciones/'+id,undefined,7);
    return {passed:edit.status===200&&[200,204].includes(del.status),status:del.status};
  });
  for(const role of ['HOST','PARKING_ADMIN']) {
    await check('infraestructura',role,'Actualizar horarios de atención propios',async()=>expectStatus(await request(role,'PUT','/estacionamientos/me/horarios',{horarios:[{dia:'LUNES',horaInicio:'08:00',horaCierre:'20:00'}]},7),200));
    await check('empresas',role,'Editar empresa propia',async()=>expectStatus(await request(role,'PATCH','/tenants/'+parks[role].tenant.id,{direccion:'Dirección de revisión'},7),200));
  }
  await check('operadores','PARKING_ADMIN','Crear cuenta de operador, asignar y desvincular',async()=>{
    const create=await request('PARKING_ADMIN','POST','/usuarios',{email:`revision.${suffix}@gmail.com`,password:'ReviewOperator!123',firstName:'Operador',lastName:'Temporal',ci:'C'+suffix,roleId:accounts.PARKING_OPERATOR.roleId},7);
    const id=create.data?.data?.user?.id;if(!id)return {...expectStatus(create,201),reason:create.data?.message};
    const assign=await request('PARKING_ADMIN','POST','/estacionamientos/'+parks.PARKING_ADMIN.id+'/operadores',{usuarioIds:[id]},7);
    const unlink=await request('PARKING_ADMIN','DELETE','/estacionamientos/'+parks.PARKING_ADMIN.id+'/operadores/'+id,undefined,7);
    const del=await request('PARKING_ADMIN','DELETE','/usuarios/'+id,undefined,7);
    return {passed:[200,201].includes(assign.status)&&unlink.status===200&&del.status===200,status:assign.status,unlink:unlink.status,del:del.status};
  });
  await check('jerarquia','GENERAL_ADMIN','No eliminar una cuenta SUPER_ADMIN',async()=>{
    const shadow=await prisma.user.create({data:{email:`shadow.${suffix}@example.com`,password:hash,firstName:'Root',lastName:'Temporal',ci:'SH'+suffix,roleId:accounts.SUPER_ADMIN.roleId,isVerified:true,status:'ACTIVE'}});
    const response=await request('GENERAL_ADMIN','DELETE','/usuarios/'+shadow.id,undefined,7);
    const after=await prisma.user.findUnique({where:{id:shadow.id}});
    return {passed:response.status===403&&after!==null,status:response.status,deleted:after===null};
  });
  await check('limites','DRIVER','Sexto intento de login en un minuto se limita',async()=>{
    let last;for(let index=0;index<6;index++)last=await request('DRIVER','POST','/auth/login',{email:'missing-rate-limit@example.com',password:'Invalid123!'},8);
    return expectStatus(last,429);
  });
  const browser=await chromium.launch({channel:'chrome'});
  const routes={DRIVER:['/dashboard'],HOST:['/dashboard/parking-admin/estacionamiento','/dashboard/parking-admin/tenants','/dashboard/parking-admin/reservas','/dashboard/parking-admin/profile'],PARKING_ADMIN:['/dashboard/parking-admin/users','/dashboard/parking-admin/estacionamiento','/dashboard/parking-admin/tenants','/dashboard/parking-admin/reservas','/dashboard/parking-admin/profile'],PARKING_OPERATOR:['/dashboard/operator/reservas','/dashboard/operator/profile'],GENERAL_ADMIN:['/dashboard/general-admin/reports','/dashboard/general-admin/users','/dashboard/general-admin/roles-permissions','/dashboard/general-admin/tenants','/dashboard/general-admin/solicitudes','/dashboard/general-admin/profile'],SUPER_ADMIN:['/dashboard/admin/reports','/dashboard/admin/users','/dashboard/admin/roles-permissions','/dashboard/admin/tenants','/dashboard/admin/solicitudes','/dashboard/admin/profile']};
  try {
    for(const role of roles) {
      const context=await browser.newContext({viewport:{width:1366,height:900}});
      await context.addInitScript(session=>{localStorage.setItem('parkingo_token',session.token);localStorage.setItem('auth-storage',JSON.stringify({state:{...session,isAuthenticated:true},version:0}));},sessions[role]);
      await context.route('http://localhost:3001/api/**',route=>route.continue({url:route.request().url().replace('http://localhost:3001','http://127.0.0.1:3301'),headers:{...route.request().headers(),'x-forwarded-for':`10.89.0.${roles.indexOf(role)+1}`}}));
      const page=await context.newPage(); let errors=[],apiErrors=[];
      page.on('pageerror',error=>errors.push(error.message.slice(0,200)));
      page.on('response',response=>{if(response.status()>=400&&/:(3001|3301)\/api\//.test(response.url()))apiErrors.push({status:response.status(),path:new URL(response.url()).pathname});});
      for(const url of routes[role]) {
        errors=[];apiErrors=[];
        try {await page.goto('http://localhost:5173'+url,{waitUntil:'domcontentloaded'});await page.getByText('Cargando módulo...',{exact:true}).waitFor({state:'hidden',timeout:15000});await page.waitForTimeout(1200);
          const text=await page.locator('body').innerText();views.push({role,route:url,landed:new URL(page.url()).pathname,errors:[...errors],apiErrors:[...apiErrors],nonEmpty:text.length>100,crashed:text.includes('Actualización de Módulo')});
          if(url.includes('roles-permissions')) {
            const create=page.getByRole('button',{name:/Crear Rol/});
            if(role==='GENERAL_ADMIN')rows.push({suite:'interfaz',role,label:'No ofrecer creación de roles a administrador general',passed:!await create.isVisible()});
            else await check('interfaz',role,'Crear Rol abre formulario funcional',async()=>{let notice='';page.once('dialog',async dialog=>{notice=dialog.message();await dialog.dismiss();});await create.click();await page.waitForTimeout(300);return {passed:!notice&&await page.getByRole('dialog').count()>0,notice};});
          }
        }catch(error){views.push({role,route:url,error:error.name});}
      }
      await page.screenshot({path:path.join(root,'role-'+role+'.png'),fullPage:true});
      if(role==='DRIVER')for(const title of ['Ticket & Reserva Activa','Mis Vehículos','Historial de Reservas','Calificar Servicio','Mi Perfil','Configuración de Interfaz (Temas y Fuentes)']) {
        await check('interfaz',role,'Abrir sección '+title,async()=>{errors=[];apiErrors=[];await page.getByTitle(title,{exact:true}).click();await page.waitForTimeout(500);return {passed:errors.length===0&&!apiErrors.some(error=>error.status>=400),errors:[...errors],apiErrors:[...apiErrors]};});
      }
      for(const forbidden of ['/dashboard/admin/reports','/dashboard/operator/reservas','/dashboard/parking-admin/users']) {
        if(role==='SUPER_ADMIN'||role==='GENERAL_ADMIN'&&forbidden!=='/dashboard/operator/reservas'||role==='PARKING_ADMIN'&&forbidden==='/dashboard/parking-admin/users'||role==='PARKING_OPERATOR'&&forbidden==='/dashboard/operator/reservas')continue;
        await check('navegacion',role,'Bloqueo de '+forbidden,async()=>{await page.goto('http://localhost:5173'+forbidden,{waitUntil:'domcontentloaded'});await page.waitForTimeout(500);return {passed:new URL(page.url()).pathname!==forbidden};});
      }
      await context.close();
    }
  }finally{await browser.close();}
  const report={date:new Date().toISOString(),isolated:true,roles,inventoryCount:inventory.length,cases:rows,views,summary:{total:rows.length,passed:rows.filter(row=>row.passed).length,failed:rows.filter(row=>!row.passed).length,views:views.length}};
  writeFileSync(path.join(root,'results.json'),JSON.stringify(report,null,2));
  console.log('Revisión por roles: '+JSON.stringify(report.summary));
  return report;
}
