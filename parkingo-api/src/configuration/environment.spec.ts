import {describe,it,expect} from 'vitest';
import {validateEnvironment} from './environment.js';
describe('Secretos de arranque',()=>{it('rechaza ausencias y claves cortas',()=>{for(const JWT_SECRET of [undefined,'','short'])expect(()=>validateEnvironment({JWT_SECRET})).toThrow('JWT_SECRET');});it('admite un secreto configurado',()=>{expect(validateEnvironment({JWT_SECRET:'a'.repeat(64)})).toHaveProperty('JWT_SECRET');});});
