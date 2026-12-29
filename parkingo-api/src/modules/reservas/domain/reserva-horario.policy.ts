import { BadRequestException } from '@nestjs/common';
export interface HorarioIngreso { dia:string;horaInicio:string;horaCierre:string }
const dias=['DOMINGO','LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'];
const minute=(time:string)=>{const match=/^(\d{2}):(\d{2})$/.exec(time);return match&&Number(match[1])<24&&Number(match[2])<60?Number(match[1])*60+Number(match[2]):-1;};
export function validarIngreso(horarios:HorarioIngreso[],inicio:Date,ahora=new Date()) {
  if(!Number.isFinite(inicio.getTime())||inicio.getTime()<ahora.getTime()-60_000)throw new BadRequestException('Selecciona una fecha de ingreso vigente.');
  const local=new Date(inicio.getTime()-4*3600000),day=local.getUTCDay(),time=local.getUTCHours()*60+local.getUTCMinutes();
  const valido=horarios.some(h=>{
    const from=minute(h.horaInicio),to=minute(h.horaCierre);if(from<0||to<0)return false;
    const name=h.dia.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
    if(from===to)return name===dias[day]; // Horario continuo de 24 horas.
    if(from<to)return name===dias[day]&&time>=from&&(time<to||(to===1439&&time===1439));
    return (name===dias[day]&&time>=from)||(name===dias[(day+6)%7]&&time<to);
  });
  if(!valido)throw new BadRequestException('El ingreso previsto está fuera del horario de atención publicado. Selecciona otra hora o consulta al parqueo.');
}
