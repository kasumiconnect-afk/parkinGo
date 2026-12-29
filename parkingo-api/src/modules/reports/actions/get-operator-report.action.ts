import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OperatorReportRepository } from '../repositories/operator-report.repository.js';
@Injectable()
export class GetOperatorReportAction {
  constructor(private readonly repository: OperatorReportRepository) {}
  async execute(user:{userId:string;roleName:string},period:'today'|'week'|'month',id?:string){
    if(!['PARKING_ADMIN','SUPER_ADMIN','GENERAL_ADMIN'].includes(user.roleName))throw new ForbiddenException('No puedes consultar reportes de operadores.');
    const rows=await this.repository.list(user.roleName==='PARKING_ADMIN'?user.userId:null,period);
    if(!id)return rows;
    const row=rows.find(row=>row.operatorId===id);
    if(!row)throw new NotFoundException('Operador no disponible para tu cuenta.');
    return row;
  }
}
