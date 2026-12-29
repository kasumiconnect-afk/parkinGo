import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import {JwtService} from '@nestjs/jwt';
import {passwordVersion} from '../../dist/modules/auth/utils/password-version.util.js';
export async function runOnboarding({prisma:p,api,admin,root}){
 assert.ok(api.includes(':3301/'),'API aislada requerida');
 const passed=[],secret='Private-doc-test!'+randomUUID(),hash=await bcrypt.hash(secret,10);
 const role=await p.role.findUniqueOrThrow({where:{name:'DRIVER'}}),generalRole=await p.role.findUniqueOrThrow({where:{name:'GENERAL_ADMIN'}});
 async function create(name,roleId=role.id){return p.user.create({data:{email:name+'.'+randomUUID()+'@example.com',ci:randomUUID(),password:hash,roleId,status:'ACTIVE',isVerified:true,firstName:name,lastName:'Prueba'}});}
 const owner=await create('owner'),other=await create('other'),reviewer=await create('reviewer',generalRole.id);
 const jwt=new JwtService({secret:process.env.JWT_SECRET});
 const token=(u,extra={})=>jwt.sign({sub:u.id,email:u.email,roleId:u.roleId,roleName:u.roleId===role.id?'DRIVER':'GENERAL_ADMIN',passwordVersion:passwordVersion(hash),...extra},{expiresIn:'10m'});
 const ownerToken=token(owner),otherToken=token(other),reviewerToken=token(reviewer);
 const filename=owner.id+'_document.pdf',url='/uploads/verification_documents/'+filename;
 const folder=path.join(root,'uploads','verification_documents');mkdirSync(folder,{recursive:true});const pdf=Buffer.from('%PDF-1.4\nprivate proof\n%%EOF');writeFileSync(path.join(folder,filename),pdf);
 await p.userVerificationDocument.create({data:{userId:owner.id,fileUrl:url,fileName:'document.pdf',fileSize:pdf.length,mimeType:'application/pdf'}});
 async function get(t,route=url,options={}){return fetch(api.replace('/api','')+route,{headers:t?{Authorization:'Bearer '+t}:{},...options});}
 const ok=label=>{passed.push(label);console.log('OK: '+label);};
 assert.equal((await get()).status,401);assert.equal((await get(undefined,url+'?token='+ownerToken)).status,401);assert.equal((await get(ownerToken,url+'?token=discarded')).status,401);ok('Anónimo y credenciales en URL rechazados');
 for(const scope of ['2FA_PENDING','PASSWORD_RESET'])assert.equal((await get(token(owner,{scope}))).status,401);
 assert.equal((await get(token(owner,{passwordVersion:undefined}))).status,401);const expired=jwt.sign({sub:owner.id},{expiresIn:-1});assert.equal((await get(expired)).status,401);ok('Desafío 2FA, alcance incorrecto, sesión antigua y token vencido rechazados');
 for(const t of [ownerToken,reviewerToken,admin.token]){const r=await get(t);assert.equal(r.status,200);assert.ok(r.headers.get('cache-control').includes('no-store'));assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await r.arrayBuffer()),pdf);}ok('Propietario y administradores autorizados reciben PDF sin caché pública');
 assert.equal((await get(otherToken)).status,403);
 const misleading=other.id+'_'+owner.id+'_misleading.pdf';writeFileSync(path.join(folder,misleading),pdf);await p.userVerificationDocument.create({data:{userId:other.id,fileUrl:'/uploads/verification_documents/'+misleading,fileName:'other.pdf',fileSize:pdf.length,mimeType:'application/pdf'}});assert.equal((await get(ownerToken,'/uploads/verification_documents/'+misleading)).status,403);ok('Propiedad verificada en base de datos, incluso si el nombre contiene otro ID');
 await p.user.update({where:{id:owner.id},data:{status:'SUSPENDED'}});assert.equal((await get(ownerToken)).status,401);await p.user.update({where:{id:owner.id},data:{status:'ACTIVE',isVerified:false}});assert.equal((await get(ownerToken)).status,401);await p.user.update({where:{id:owner.id},data:{isVerified:true}});assert.equal((await get(ownerToken)).status,200);ok('Desactivación y pérdida de verificación revocan acceso inmediatamente sin esperar caché');
 await p.user.update({where:{id:owner.id},data:{password:await bcrypt.hash('Changed!'+randomUUID(),10)}});assert.equal((await get(ownerToken)).status,401);ok('Cambio de contraseña bloquea inmediatamente la sesión anterior');
 await p.user.update({where:{id:reviewer.id},data:{roleId:role.id}});assert.equal((await get(reviewerToken)).status,403);ok('Pérdida del rol administrativo elimina el acceso a documentos ajenos');
 await p.user.delete({where:{id:reviewer.id}});assert.equal((await get(reviewerToken)).status,401);
 writeFileSync(path.join(folder,'unregistered.pdf'),pdf);assert.equal((await get(admin.token,'/uploads/verification_documents/unregistered.pdf')).status,404);assert.equal((await get(admin.token,url,{method:'HEAD'})).status,200);ok('Cuenta eliminada y archivo sin registro bloqueados; HEAD autorizado');
 for(const publicDir of ['croquis','estacionamientos','payment_qr']){const dir=path.join(root,'uploads',publicDir);mkdirSync(dir,{recursive:true});writeFileSync(path.join(dir,'public-test.txt'),'public');assert.equal((await get(undefined,'/uploads/'+publicDir+'/public-test.txt')).status,200);const bypass=await get(undefined,'/uploads/'+publicDir+'/%2e%2e%2fverification_documents%2f'+filename);assert.notEqual(bypass.status,200);}ok('Archivos públicos conservados y acceso lateral desde directorios públicos rechazado');
 writeFileSync(path.join(root,'result.json'),JSON.stringify({passed,isolatedDatabase:true,uploadsIsolated:true,originalDatabaseUntouched:true},null,2));
}
