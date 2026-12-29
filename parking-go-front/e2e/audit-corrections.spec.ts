import { test, expect } from '@playwright/test';
import { hasOverstay, reservationNotices } from '../src/modules/reservas/domain/reservationNotices';
import type { BoletaReserva } from '../src/modules/driver/domain/DriverBooking';
test.use({channel:'chrome'});
test('exceso antiguo conserva aviso, sin cobro automático, y salida elimina alerta',()=>{
 const now=Date.parse('2026-12-16T20:00:00Z');
 const booking={id:'stay',codigoReserva:'TEST',estado:'EN_CURSO',fechaCreacion:'2026-12-01T12:00:00Z',detalles:[{finReserva:'2026-12-02T12:00:00Z',movimientos:[{tipoMovimiento:'ENTRADA'}]}]} as BoletaReserva;
 expect(hasOverstay(booking,now)).toBe(true);expect(reservationNotices([booking],now)[0].message).toContain('no hay cobro adicional automático');
 booking.detalles[0].movimientos!.push({tipoMovimiento:'SALIDA'} as NonNullable<BoletaReserva['detalles'][number]['movimientos']>[number]);
 expect(hasOverstay(booking,now)).toBe(false);expect(reservationNotices([booking],now)).toEqual([]);
});
test('términos sin conexión muestran error sin texto comercial de respaldo',async({page})=>{
 await page.route('http://localhost:3001/api/**',route=>route.fulfill({status:503,json:{message:'Sin conexión'}}));await page.goto('/terminos');
 await expect(page.getByRole('alert')).toContainText('No se pudo consultar');await expect(page.getByRole('button',{name:'Reintentar'})).toBeVisible();
});
test('privacidad vacía informa ausencia sin inventar política',async({page})=>{
 await page.route('http://localhost:3001/api/**',route=>route.fulfill({json:[]}));await page.goto('/privacidad');await expect(page.getByRole('status')).toContainText('No hay un documento de privacidad publicado');
});
test('matriz muestra solo permisos asignados y no simula guardado',async({page})=>{
 await page.addInitScript(()=>{const token='audit-test';localStorage.setItem('parkingo_token',token);localStorage.setItem('auth-storage',JSON.stringify({state:{user:{id:'admin',role:'SUPER_ADMIN',firstName:'Admin',lastName:'Prueba'},token,isAuthenticated:true},version:0}));});
 await page.route('http://localhost:3001/api/**',route=>{const url=new URL(route.request().url());return route.fulfill({json:url.pathname==='/api/roles'?{data:{roles:[{id:'root',name:'SUPER_ADMIN',permissions:[]}]}}:url.pathname==='/api/permissions'?{data:{permissions:[{id:'read',name:'Consultar reservas'}]}}:[]});});
 await page.goto('/dashboard/admin/roles-permissions');await expect(page.getByRole('checkbox')).toBeDisabled();await expect(page.getByRole('checkbox')).not.toBeChecked();await expect(page.getByRole('button',{name:/Guardar/})).toHaveCount(0);
});
