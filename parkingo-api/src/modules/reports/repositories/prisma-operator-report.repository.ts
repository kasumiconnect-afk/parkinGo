import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service.js';
import { OperatorReportRepository } from './operator-report.repository.js';
import type { OperatorReport } from '../dto/operator-report.dto.js';

export function operatorPeriod(period: 'today'|'week'|'month', now = new Date()) {
  const local=new Date(now.getTime()-4*3600000);
  const start=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate(),4));
  if(period==='week')start.setUTCDate(start.getUTCDate()-((local.getUTCDay()+6)%7));
  if(period==='month')start.setUTCDate(1);
  return {start,end:now};
}
@Injectable()
export class PrismaOperatorReportRepository implements OperatorReportRepository {
  constructor(private readonly prisma: PrismaService) {}
  async list(ownerId: string|null, period: 'today'|'week'|'month'): Promise<OperatorReport[]> {
    const {start,end}=operatorPeriod(period);
    return this.prisma.$transaction(async tx=>{
      const operators=await tx.user.findMany({where:{role:{name:'PARKING_OPERATOR'},status:{not:'DELETED'},...(ownerId?{createdById:ownerId}:{})},select:{id:true,firstName:true,lastName:true,estacionamiento:{select:{nombre:true}}}});
      if(!operators.length)return [];
      const ids=operators.map(op=>op.id);
      const [moves,payments]=await Promise.all([
        tx.movimiento.groupBy({by:['operadorId'],where:{operadorId:{in:ids},fechaHora:{gte:start,lte:end}},_count:{_all:true}}),
        tx.$queryRaw<Array<{operatorId:string;tickets:bigint;revenue:number}>>(Prisma.sql`
          SELECT r.operador_id AS "operatorId",COUNT(DISTINCT r.id) AS tickets,COALESCE(SUM(p.monto),0)::float8 AS revenue
          FROM pagos p JOIN reservaciones r ON r.id=p.reservacion_id
          WHERE p.estado='COMPLETADO' AND p.fecha_pago>=${start} AND p.fecha_pago<=${end}
          AND r.operador_id IN (${Prisma.join(ids)}) GROUP BY r.operador_id`),
      ]);
      return operators.map(op=>({operatorId:op.id,operatorName:`${op.firstName} ${op.lastName}`.trim(),period,branchName:op.estacionamiento?.nombre??'Sin parqueo asignado',operationsCount:moves.find(m=>m.operadorId===op.id)?._count._all??0,totalTickets:Number(payments.find(p=>p.operatorId===op.id)?.tickets??0),totalRevenue:Number(payments.find(p=>p.operatorId===op.id)?.revenue??0),averageHandlingSeconds:null,shiftHoursCompleted:null,incidentsReported:null}));
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
  }
}
