import {describe,it,expect} from 'vitest';
import {validarIngreso} from './reserva-horario.policy.js';
const now=new Date('2026-12-16T12:00:00Z');
const schedule=[{dia:'MIERCOLES',horaInicio:'08:00',horaCierre:'20:00'}];
describe('Horario de ingreso previsto, Bolivia',()=>{
 it('admite ingreso dentro del horario y no limita duración nocturna',()=>{expect(()=>validarIngreso(schedule,new Date('2026-12-16T23:00:00Z'),now)).not.toThrow();});
 it.each(['2026-12-16T11:59:00Z','2026-12-17T00:00:00Z','2026-12-17T15:00:00Z'])('rechaza ingreso fuera de horario: %s',date=>{expect(()=>validarIngreso(schedule,new Date(date),now)).toThrow();});
 it('admite ingreso después de medianoche en horario del día anterior',()=>{expect(()=>validarIngreso([{dia:'MIERCOLES',horaInicio:'22:00',horaCierre:'06:00'}],new Date('2026-12-17T07:00:00Z'),now)).not.toThrow();});
 it('horario continuo 00:00–00:00 admite cualquier hora del día',()=>{expect(()=>validarIngreso([{dia:'MIERCOLES',horaInicio:'00:00',horaCierre:'00:00'}],new Date('2026-12-17T03:59:00Z'),now)).not.toThrow();});
 it('no inventa horarios si no hay configuración',()=>{expect(()=>validarIngreso([],now,now)).toThrow('fuera');});
 it('rechaza fecha pasada fuera de tolerancia de emisión',()=>{expect(()=>validarIngreso(schedule,new Date('2026-12-15T18:00:00Z'),now)).toThrow('vigente');});
});
