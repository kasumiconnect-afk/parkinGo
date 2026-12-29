import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { TotpService } from '../dist/modules/auth/services/totp.service.js';

export async function reviewUploads(prisma, api, root) {
  if(!api.includes(':3301/'))throw Error('Solo API aislada.');
  const suffix=randomBytes(6).toString('hex'), password='Review!'+randomBytes(16).toString('hex');
  const cases=[],tokens={};
  async function call(role,method,url,body) {
    const multipart=body instanceof FormData;
    const response=await fetch(api+url,{method,headers:{'X-Forwarded-For':role==='HOST'?'10.91.0.1':'10.91.0.2',...(!multipart?{'Content-Type':'application/json'}:{}),...(tokens[role]?{Authorization:'Bearer '+tokens[role]}:{})},...(body!==undefined?{body:multipart?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
    return {status:response.status,data:await response.json()};
  }
  async function check(label,run){try{const result=await run();cases.push({label,...result});if(!result.passed)console.log('HALLAZGO: '+label+' ('+result.status+')');}catch(error){cases.push({label,passed:false,error:error.name});}}
  const uploadRoot=path.resolve('uploads');
  try {
    const owners={};
    for(const role of ['PARKING_ADMIN','HOST']){
      const r=await prisma.role.findUniqueOrThrow({where:{name:role}});
      const user=await prisma.user.create({data:{email:`upload.${role}.${suffix}@example.com`,password:await bcrypt.hash(password,10),firstName:'Archivos',lastName:'Revisión',ci:role+suffix,roleId:r.id,isVerified:true,status:'ACTIVE'}});
      const company=await prisma.tenant.create({data:{nombre:'Revisión archivos',nit:role.slice(0,3)+suffix,razonSocial:'Revisión',usuarioId:user.id}});
      const park=await prisma.estacionamiento.create({data:{nombre:'Parqueo archivos',direccion:'Prueba',latitud:-17.78,longitud:-63.18,tenantId:company.id,estado:'APROBADO'}});
      const level=await prisma.nivel.create({data:{codigo:'PB',estacionamientoId:park.id}});owners[role]={user,park,level};
      const login=await call(role,'POST','/auth/login',{email:user.email,password});tokens[role]=login.data.data.token;
    }
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK9sAAAAASUVORK5CYII=','base64');
    await check('Foto PNG propia: subir, impedir eliminación ajena y eliminar',async()=>{
      const body=new FormData();body.append('fotos',new Blob([png],{type:'image/png'}),'review-'+suffix+'.png');
      const uploaded=await call('PARKING_ADMIN','POST','/estacionamientos/me/fotos',body);const photo=uploaded.data?.[0];
      if(!photo)return {passed:false,status:uploaded.status};
      const stranger=await call('HOST','DELETE','/estacionamientos/me/fotos/'+photo.id);
      const own=await call('PARKING_ADMIN','DELETE','/estacionamientos/me/fotos/'+photo.id);
      return {passed:uploaded.status===201&&stranger.status===403&&own.status===200,status:uploaded.status,other:stranger.status,deleted:own.status};
    });
    await check('Rechazar texto plano como fotografía',async()=>{
      const body=new FormData();body.append('fotos',new Blob(['Archivo inocuo de revisión'],{type:'text/plain'}),'review-'+suffix+'.txt');
      const response=await call('PARKING_ADMIN','POST','/estacionamientos/me/fotos',body);
      return {passed:response.status===400,status:response.status};
    });
    await check('Fondo PNG del croquis: carga, persistencia y consulta',async()=>{
      const body=new FormData();body.append('file',new Blob([png],{type:'image/png'}),'review-'+suffix+'.png');
      const response=await call('PARKING_ADMIN','POST','/estacionamientos/me/niveles/'+owners.PARKING_ADMIN.level.id+'/croquis/fondo-imagen',body);
      return {passed:response.status===201&&Boolean(response.data?.fondoImagenUrl),status:response.status};
    });
    let registration, registeredEmail=`pdf.review.${suffix}@gmail.com`;
    await check('Registro de propietario con PDF y verificación OTP sin acceso prematuro',async()=>{
      const form=new FormData();for(const [key,value] of Object.entries({email:registeredEmail,password,firstName:'Registro',lastName:'Temporal',ci:'PDF'+suffix,roleName:'PARKING_ADMIN',acceptedTerms:'true'}))form.append(key,value);
      form.append('document',new Blob(['%PDF-1.4\n% Documento inocuo de revisión\n%%EOF'],{type:'application/pdf'}),'review-'+suffix+'.pdf');
      registration=await call('NEW','POST','/auth/register',form);
      if(registration.status!==201)return {passed:false,status:registration.status,reason:registration.data?.message};
      const logs=readFileSync(path.join(root,'api-test.log'),'utf8');
      const line=logs.split('\n').findLast(line=>line.includes(registeredEmail)&&line.includes('CÓDIGO OTP'));
      const otp=line?.match(/Código: \[\s*(\d{6})\s*\]/)?.[1];
      if(!otp)return {passed:false,status:registration.status,reason:'No se pudo obtener OTP del transporte local de desarrollo.'};
      const verified=await call('NEW','POST','/auth/verify-otp',{email:registeredEmail,code:otp});
      const login=await call('NEW','POST','/auth/login',{email:registeredEmail,password});
      return {passed:verified.status===200&&!verified.data?.data?.token&&login.status===401,status:verified.status,login:login.status};
    });
    await check('Documento de verificación no accesible sin sesión',async()=>{
      if(!registration?.data?.data?.id)return {passed:false,status:0,reason:'Registro previo no completado'};
      const doc=await prisma.userVerificationDocument.findFirstOrThrow({where:{userId:registration.data.data.id}});
      const response=await fetch(api.replace('/api','')+doc.fileUrl,{signal:AbortSignal.timeout(5000)});
      return {passed:[401,403,404].includes(response.status),status:response.status};
    });
    if(registration?.data?.data?.id) {
      const doc=await prisma.userVerificationDocument.findFirstOrThrow({where:{userId:registration.data.data.id}});
      const role=await prisma.role.findUniqueOrThrow({where:{name:'GENERAL_ADMIN'}});
      const totp=new TotpService(new ConfigService());const seed=totp.generateSecret();
      const admin=await prisma.user.create({data:{email:`doc.admin.${suffix}@example.com`,password:await bcrypt.hash(password,10),firstName:'Documento',lastName:'Admin',ci:'DOC'+suffix,roleId:role.id,isVerified:true,status:'ACTIVE',twoFactorEnabled:true,twoFactorSecret:totp.encryptSecret(seed)}});
      const challenge=await call('DOCADMIN','POST','/auth/login',{email:admin.email,password});
      async function documentStatus(token){return (await fetch(api.replace('/api','')+doc.fileUrl,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(5000)})).status;}
      await check('PDF rechaza desafío 2FA sin completar segundo factor',async()=>{
        const token=challenge.data?.data?.challengeToken;if(!token)return {passed:false,status:challenge.status};
        const status=await documentStatus(token);return {passed:[401,403].includes(status),status};
      });
      const completed=await call('DOCADMIN','POST','/auth/2fa/verify',{challengeToken:challenge.data.data.challengeToken,code:totp.generateCode(seed)});
      const token=completed.data.data.token;
      await check('PDF accesible con sesión administrativa completa',async()=>{const status=await documentStatus(token);return {passed:status===200,status};});
      await prisma.user.update({where:{id:admin.id},data:{password:await bcrypt.hash(password+'changed',10)}});
      await check('PDF rechaza sesión anterior al cambio de contraseña',async()=>{
        const status=await documentStatus(token);return {passed:[401,403].includes(status),status};
      });
      await prisma.user.update({where:{id:admin.id},data:{status:'SUSPENDED'}});
      await check('PDF rechaza sesión de administrador suspendido',async()=>{
        const status=await documentStatus(token);return {passed:[401,403].includes(status),status};
      });
    }
  } finally {
    // Eliminar exclusivamente los archivos nuevos identificados con el sufijo de esta ejecución.
    if(existsSync(uploadRoot))for(const relative of readdirSync(uploadRoot,{recursive:true})){
      const file=path.resolve(uploadRoot,String(relative));
      if(String(relative).includes(suffix)&&file.startsWith(uploadRoot+path.sep))unlinkSync(file);
    }
  }
  writeFileSync(path.join(root,'uploads-results.json'),JSON.stringify(cases,null,2));
  console.log('Archivos y registro: '+cases.filter(item=>item.passed).length+'/'+cases.length+' aprobados.');
}
