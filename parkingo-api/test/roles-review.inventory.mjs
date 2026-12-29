import 'reflect-metadata';
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RequestMethod } from '@nestjs/common';

const rows=[];
for(const file of readdirSync('dist/modules',{recursive:true}).filter(file=>String(file).endsWith('.controller.js'))) {
  const exports=await import(pathToFileURL(path.resolve('dist/modules',String(file))).href);
  for(const cls of Object.values(exports)) {
    if(typeof cls!=='function'||!Reflect.hasMetadata('path',cls))continue;
    for(const name of Object.getOwnPropertyNames(cls.prototype)) {
      const fn=cls.prototype[name];
      if(typeof fn!=='function'||!Reflect.hasMetadata('method',fn))continue;
      const guards=[...(Reflect.getMetadata('__guards__',cls)||[]),...(Reflect.getMetadata('__guards__',fn)||[])].map(guard=>guard.name);
      for(const prefix of [Reflect.getMetadata('path',cls)].flat())for(const endpoint of [Reflect.getMetadata('path',fn)].flat())rows.push({controller:cls.name,handler:name,method:RequestMethod[Reflect.getMetadata('method',fn)],path:'/api/'+[prefix,endpoint].filter(Boolean).join('/').replace(/\/+$/,''),roles:Reflect.getMetadata('roles',fn)||Reflect.getMetadata('roles',cls)||[],authenticated:guards.includes('JwtAuthGuard'),guards});
    }
  }
}
mkdirSync('.tmp/roles-audit',{recursive:true});
writeFileSync('.tmp/roles-audit/inventory.json',JSON.stringify(rows,null,2));
console.log('Rutas inventariadas, incluidos alias: '+rows.length);
