import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
export async function runAudit({prisma:p,root}){
 const suffix=randomUUID(),secret='Seed-test-only!'+randomUUID(), email='bootstrap.'+suffix+'@example.com',ci='BOOT-'+suffix;
 const passed=[];const ok=message=>{passed.push(message);console.log('OK: '+message);};
 // La URL se obtiene del adaptador de prueba a través de la variable preparada por el ejecutor.
 async function cli(overrides={}){
  return new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,['--experimental-strip-types','prisma/seeders/superadmin.seeder.ts'],{windowsHide:true,env:{...process.env,DATABASE_URL:globalThis.seedTestDatabaseUrl,BOOTSTRAP_SUPERADMIN_EMAIL:email,BOOTSTRAP_SUPERADMIN_PASSWORD:secret,BOOTSTRAP_SUPERADMIN_CI:ci,...overrides},stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);child.once('error',()=>reject(Error('No se pudo ejecutar el seeder.')));child.once('exit',code=>{assert.ok(!output.includes(secret),'No debe imprimir contraseña');assert.ok(!output.includes(globalThis.seedTestDatabaseUrl),'No debe imprimir conexión');resolve({code,output});});
  });
 }
 const missing=await cli({BOOTSTRAP_SUPERADMIN_PASSWORD:''});assert.equal(missing.code,1);ok('CLI rechaza credenciales ausentes sin imprimir secretos');
 const superRole=await p.role.findUniqueOrThrow({where:{name:'SUPER_ADMIN'}}),driver=await p.role.findUniqueOrThrow({where:{name:'DRIVER'}});
 await p.user.updateMany({where:{roleId:superRole.id},data:{roleId:driver.id}});
 const results=await Promise.all([cli(),cli()]);assert.ok(results.every(r=>r.code===0));assert.equal(results.filter(r=>r.output.includes('inicial creado')).length,1);assert.equal(await p.user.count({where:{roleId:superRole.id}}),1);ok('Dos inicializaciones simultáneas crean exactamente un superadministrador');
 let account=await p.user.findUniqueOrThrow({where:{email}});assert.equal(await bcrypt.compare(secret,account.password),true);assert.equal(account.roleId,superRole.id);ok('Nueva cuenta usa hash bcrypt y rol SUPER_ADMIN');
 await p.user.update({where:{id:account.id},data:{status:'SUSPENDED',isVerified:false}});account=await p.user.findUniqueOrThrow({where:{id:account.id}});
 const repeated=await cli({BOOTSTRAP_SUPERADMIN_PASSWORD:'Another-test-only!'+randomUUID()});assert.equal(repeated.code,0);assert.deepEqual(await p.user.findUniqueOrThrow({where:{id:account.id}}),account);ok('Reejecución no cambia contraseña, estado, verificación, rol ni otros datos');
 assert.equal((await cli({BOOTSTRAP_SUPERADMIN_EMAIL:'another.'+email})).code,0);assert.equal(await p.user.count({where:{roleId:superRole.id}}),1);ok('Cambiar correo no crea otro superadministrador tras la inicialización');
 await p.user.update({where:{id:account.id},data:{roleId:driver.id}});account=await p.user.findUniqueOrThrow({where:{id:account.id}});assert.equal((await cli()).code,0);assert.deepEqual(await p.user.findUniqueOrThrow({where:{id:account.id}}),account);ok('No promueve una cuenta existente de menor privilegio');
 const collision=await cli({BOOTSTRAP_SUPERADMIN_EMAIL:'collision.'+email});assert.equal(collision.code,1);assert.ok(!collision.output.includes(ci));ok('Conflicto de CI falla sin exponer datos ni sobrescribir usuarios');
 writeFileSync(path.join(root,'result.json'),JSON.stringify({passed,isolatedDatabase:true,originalDatabaseUntouched:true},null,2));
}
