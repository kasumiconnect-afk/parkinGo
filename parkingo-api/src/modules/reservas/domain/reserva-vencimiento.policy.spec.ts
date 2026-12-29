import { describe, expect, it } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { ReservaVencimientoPolicy, type ReservaParaVencimiento } from './reserva-vencimiento.policy.js';

const policy = new ReservaVencimientoPolicy();
const base: ReservaParaVencimiento = {
  estado: 'PENDIENTE_PAGO', fechaCreacion: new Date('2026-12-15T12:00:00Z'),
  pagos: [{ estado:'PENDIENTE', metodoPago:'EFECTIVO' }],
  detalles: [{ inicioReserva:new Date('2026-12-15T14:00:00Z'), finReserva:new Date('2026-12-15T15:00:00Z'), movimientos:[] }],
};
describe('Política de vencimiento sin cambios de esquema',()=>{
  it('QR pendiente usa creación +15 minutos, incluso para reservas futuras',()=>{
    const qr={...base,pagos:[{estado:'PENDIENTE',metodoPago:'QR'}]};
    expect(policy.getVencimiento(qr)?.fechaLimite.toISOString()).toBe('2026-12-15T12:15:00.000Z');
    expect(policy.estaVencida(qr,new Date('2026-12-15T12:14:59.999Z'))).toBe(false);
    expect(policy.estaVencida(qr,new Date('2026-12-15T12:15:00Z'))).toBe(true);
  });
  it('efectivo se conserva hasta la llegada prevista +15 minutos',()=>{
    expect(policy.getVencimiento(base)?.fechaLimite.toISOString()).toBe('2026-12-15T14:15:00.000Z');
    expect(policy.estaVencida(base,new Date('2026-12-15T12:30:00Z'))).toBe(false);
  });
  it('reservas creadas después del inicio tienen plazo desde su creación',()=>{
    expect(policy.getVencimiento({...base,fechaCreacion:new Date('2026-12-15T14:05:00Z')})?.fechaLimite.toISOString()).toBe('2026-12-15T14:20:00.000Z');
  });
  it('ningún plazo sobrepasa el fin del horario',()=>{
    const short={...base,detalles:[{...base.detalles[0],finReserva:new Date('2026-12-15T14:05:00Z')}]};
    expect(policy.getVencimiento(short)?.fechaLimite.toISOString()).toBe('2026-12-15T14:05:00.000Z');
  });
  it('pagada sin llegada conserva el horario completo, sin usar el plazo de efectivo',()=>{
    const paid={...base,estado:'CONFIRMADA'};
    expect(policy.getVencimiento(paid)).toEqual({fechaLimite:new Date('2026-12-15T15:00:00Z'),motivo:'SIN_LLEGADA'});
    expect(policy.estaVencida(paid,new Date('2026-12-15T14:30:00Z'))).toBe(false);
  });
  it('un pago completado impide cancelar por falta de pago aunque el estado esté desactualizado',()=>{
    expect(policy.getVencimiento({...base,pagos:[{estado:'COMPLETADO',metodoPago:'QR'}]})?.motivo).toBe('SIN_LLEGADA');
  });
  it.each(['EN_CURSO','COMPLETADA','CANCELADA'])('nunca vence una boleta %s',estado=>{
    expect(policy.estaVencida({...base,estado},new Date('2030-01-01'))).toBe(false);
  });
  it('no cancela una boleta con una entrada en cualquiera de sus plazas',()=>{
    const partial={...base,detalles:[base.detalles[0],{...base.detalles[0],movimientos:[{tipoMovimiento:'ENTRADA'}]}]};
    expect(policy.estaVencida(partial,new Date('2030-01-01'))).toBe(false);
  });
  it('sin detalles o fechas válidas conserva la reserva para revisión',()=>{
    expect(policy.getVencimiento({...base,detalles:[]})).toBeNull();
    expect(policy.getVencimiento({...base,fechaCreacion:new Date('invalid')})).toBeNull();
  });
  it('QR antiguo sin pagos reconoce el token protegido',()=>{
    expect(policy.getVencimiento({...base,pagos:[],qrToken:'PARKINGO:PROTECTED_PENDING_PAYMENT:TKT-1'})?.fechaLimite.toISOString()).toBe('2026-12-15T12:15:00.000Z');
  });
  it('plazos configurables sin alterar fechas guardadas',()=>{
    const custom=new ReservaVencimientoPolicy(new ConfigService({RESERVA_PAGO_PLAZO_MINUTOS:'30',RESERVA_LLEGADA_TOLERANCIA_MINUTOS:'20'}));
    expect(custom.getVencimiento(base)?.fechaLimite.toISOString()).toBe('2026-12-15T14:20:00.000Z');
  });
  it.each(['0','-1','abc','1.5','1441'])('rechaza configuración inválida %s',value=>{
    expect(()=>new ReservaVencimientoPolicy(new ConfigService({RESERVA_PAGO_PLAZO_MINUTOS:value}))).toThrow();
  });
});
