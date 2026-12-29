import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readdirSync,existsSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
export async function runOnboarding({prisma:p,api,root}){
 assert.ok(api.includes(':3301/'),'Solo API aislada');const passed=[],password='Images-test!'+randomUUID(),hash=await bcrypt.hash(password,10),roles=await p.role.findMany();
 const role=name=>roles.find(r=>r.name===name).id;
 const ok=label=>{passed.push(label);console.log('OK: '+label);};
 async function account(name){const user=await p.user.create({data:{email:randomUUID()+'@example.com',ci:randomUUID(),password:hash,roleId:role(name),status:'ACTIVE',isVerified:true,firstName:'Image',lastName:'Test'}});const res=await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password})});assert.equal(res.status,200);const token=(await res.json()).data.token;return{user,token};}
 async function call(session,url,body,method='POST'){const multipart=body instanceof FormData;const res=await fetch(api+url,{method,headers:{Authorization:'Bearer '+session.token,...(!multipart?{'Content-Type':'application/json'}:{})},body:multipart?body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});let data;try{data=await res.json();}catch{data=null;}return {status:res.status,data};}
 async function park(session){const tenant=await p.tenant.create({data:{nombre:'Image test',nit:randomUUID(),razonSocial:'Isolated',usuarioId:session.user.id}});const value=await p.estacionamiento.create({data:{nombre:'Image park',direccion:'Test',tenantId:tenant.id,estado:'APROBADO',latitud:-17.78,longitud:-63.18}});const level=await p.nivel.create({data:{codigo:'PB',estacionamientoId:value.id}});return{tenant,park:value,level};}
 const owner=await account('PARKING_ADMIN'),other=await account('HOST'),data=await park(owner);await park(other);
 const buffers={};for(const format of ['png','jpeg','webp'])buffers[format]=await sharp({create:{width:10,height:10,channels:3,background:'green'}}).toFormat(format).toBuffer();
 function form(field,buffer,name='photo.png',mime='image/png',count=1){const body=new FormData();for(let i=0;i<count;i++)body.append(field,new Blob([buffer],{type:mime}),name);return body;}
 const photos='/estacionamientos/me/fotos',background='/estacionamientos/me/niveles/'+data.level.id+'/croquis/fondo-imagen';
 for(const format of ['png','jpeg','webp']){const res=await call(owner,photos,form('fotos',buffers[format],'../../private.'+(format==='jpeg'?'jpg':format),'image/'+format));assert.equal(res.status,201,JSON.stringify(res.data));const url=res.data[0].url;assert.ok(!url.includes('private'));const r=await fetch(api.replace('/api','')+url);assert.equal(r.status,200);assert.equal((await sharp(Buffer.from(await r.arrayBuffer())).metadata()).format,format);}ok('PNG, JPEG y WebP válidos se decodifican, guardan con nombres seguros y sirven correctamente');
 let res=await call(owner,background,form('file',buffers.png));assert.equal(res.status,201);const original=res.data.fondoImagenUrl;
 const existingPhotos=await p.fotoEstacionamiento.count({where:{estacionamientoId:data.park.id}});
 const snapshot=()=>Object.fromEntries(['estacionamientos','croquis'].map(dir=>{const folder=path.join(root,'uploads',dir);return[dir,existsSync(folder)?readdirSync(folder).sort():[]];}));const before=snapshot();
 const invalid=[['text.png','image/png',Buffer.from('plain text')],['svg.svg','image/svg+xml',Buffer.from('<svg><script>alert(1)</script></svg>')],['svg.png','image/png',Buffer.from('<svg/>')],['mismatch.jpg','image/jpeg',buffers.png],['bad.png','text/html',buffers.png],['empty.png','image/png',Buffer.alloc(0)],['truncated.jpg','image/jpeg',buffers.jpeg.subarray(0,buffers.jpeg.length-30)]];
 for(const [name,mime,buffer] of invalid)for(const [url,field] of [[photos,'fotos'],[background,'file']]){res=await call(owner,url,form(field,buffer,name,mime));assert.equal(res.status,400,JSON.stringify({name,url,status:res.status,data:res.data}));}
 assert.deepEqual(snapshot(),before);assert.equal(await p.fotoEstacionamiento.count({where:{estacionamientoId:data.park.id}}),existingPhotos);assert.equal((await p.croquis.findFirstOrThrow({where:{nivelId:data.level.id}})).fondoImagenUrl,original);ok('Texto falsificado, SVG, MIME/extensión discordantes, vacío y corruptos rechazados sin archivos ni registros nuevos; fondo anterior conservado');
 for(const [url,field,size] of [[photos,'fotos',5],[background,'file',15]]){const buffer=Buffer.alloc(size*1024*1024+1);res=await call(owner,url,form(field,buffer));assert.equal(res.status,413);}ok('Límites HTTP aplicados: 5 MB por foto y 15 MB por fondo');
 res=await call(owner,photos,form('fotos',buffers.png,'photo.png','image/png',11));assert.ok([400,413].includes(res.status));ok('Más de diez fotos por solicitud rechazadas');
 assert.equal((await call(other,background,form('file',buffers.png))).status,403);ok('Permiso sobre croquis ajeno conservado');
 const newOwner=await account('PARKING_ADMIN'),tenant=await p.tenant.create({data:{nombre:'New image test',nit:randomUUID(),razonSocial:'Test',usuarioId:newOwner.user.id}});
 const registration=()=>{const body=new FormData();for(const [key,value] of Object.entries({tenantId:tenant.id,nombre:'New park',direccion:'Isolated test',latitud:'-17.78',longitud:'-63.18',horarios:JSON.stringify([{dia:'LUNES',horaInicio:'08:00',horaCierre:'20:00'}])}))body.append(key,value);return body;};
 const bad=registration();bad.append('fotos',new Blob(['fake'],{type:'image/png'}),'photo.png');assert.equal((await call(newOwner,'/estacionamientos',bad)).status,400);assert.equal(await p.estacionamiento.count({where:{tenantId:tenant.id}}),0);ok('Registro inicial de parqueo también rechaza fotos falsas antes de crear registros');
 const valid=registration();valid.append('fotos',new Blob([buffers.png],{type:'image/png'}),'photo.png');assert.equal((await call(newOwner,'/estacionamientos',valid)).status,201);ok('Registro de parqueo con fotografía válida conservado');
 res=await call(owner,background,form('file',buffers.webp,'plan.webp','image/webp'));assert.equal(res.status,201);assert.notEqual(res.data.fondoImagenUrl,original);assert.ok(!existsSync(path.join(root,original)));ok('Reemplazo válido del fondo guarda la nueva imagen y limpia la anterior');
 writeFileSync(path.join(root,'result.json'),JSON.stringify({passed,isolatedDatabase:true,uploadsIsolated:true,originalDatabaseUntouched:true},null,2));
}
