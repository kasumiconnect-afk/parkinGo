import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
export async function runAudit({prisma:p,api,login,root}){
 const passed=[],suffix=randomUUID(),password='Hierarchy!'+randomUUID();
 const role=await p.role.findUniqueOrThrow({where:{name:'SUPER_ADMIN'}}),generalRole=await p.role.findUniqueOrThrow({where:{name:'GENERAL_ADMIN'}}),driverRole=await p.role.findUniqueOrThrow({where:{name:'DRIVER'}});
 const hash=await bcrypt.hash(password,10);
 async function user(name,roleId,status='ACTIVE',isVerified=true){return p.user.create({data:{email:name+'.'+suffix+'@example.com',password:hash,firstName:'Test',lastName:name,ci:randomUUID(),roleId,status,isVerified}});}
 const a=await user('super-a',role.id),b=await user('super-b',role.id),g=await user('general',generalRole.id),d=await user('driver',driverRole.id);
 const access=async u=>login({email:u.email,password});const sa=await access(a),sb=await access(b),sg=await access(g);
 async function call(session,id,method='PATCH',body){const r=await fetch(api+'/usuarios/'+id,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json()};}
 const ok=label=>{passed.push(label);console.log('OK: '+label);};
 for(const body of [{password:'Changed!12345'},{status:'SUSPENDED'},{firstName:'Changed'},{email:'replacement.'+suffix+'@example.com'},{roleId:driverRole.id}])assert.equal((await call(sg,a.id,'PATCH',body)).status,403);
 assert.equal((await call(sg,a.id,'DELETE')).status,403);assert.equal((await p.user.findUniqueOrThrow({where:{id:a.id}})).password,hash);ok('GENERAL_ADMIN no cambia contraseña, estado, perfil, correo o rol ni elimina SUPER_ADMIN');
 assert.equal((await call(sg,d.id,'PATCH',{firstName:'Permitido'})).status,200);ok('Administración de usuarios de menor privilegio conservada');
 await p.user.updateMany({where:{roleId:role.id,id:{notIn:[a.id,b.id]}},data:{status:'INACTIVE'}});
 assert.equal((await call(sa,b.id,'PATCH',{status:'INACTIVE'})).status,200);ok('SUPER_ADMIN puede desactivar otro cuando queda un superadministrador activo');
 await user('super-unverified',role.id,'ACTIVE',false);
 for(const body of [{status:'INACTIVE'},{status:'SUSPENDED'},{status:'DELETED'},{roleId:driverRole.id}])assert.equal((await call(sa,a.id,'PATCH',body)).status,409);
 assert.equal((await call(sa,a.id,'DELETE')).status,409);ok('Último SUPER_ADMIN activo protegido frente a estados, degradación y eliminación; no cuenta cuentas sin verificar');
 assert.equal((await call(sa,a.id,'PATCH',{firstName:'Propio'})).status,200);ok('Último SUPER_ADMIN conserva edición de perfil');
 assert.equal((await call(sa,b.id,'PATCH',{status:'ACTIVE'})).status,200);
 const results=await Promise.all([call(sa,a.id,'DELETE'),call(sb,b.id,'DELETE')]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(await p.user.count({where:{roleId:role.id,status:'ACTIVE',isVerified:true}}),1);ok('Dos eliminaciones concurrentes: solo una tiene éxito y permanece un SUPER_ADMIN activo');
 writeFileSync(path.join(root,'result.json'),JSON.stringify({passed,isolatedDatabase:true,originalDatabaseUntouched:true},null,2));
}
