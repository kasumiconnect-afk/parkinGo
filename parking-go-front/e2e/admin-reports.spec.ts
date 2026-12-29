import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { AdminAnalytics } from '../src/modules/admin/domain/AdminAnalytics';
import { formatKpiValue, generalAnalyticsCsv, selectChartPoints } from '../src/modules/admin/domain/analyticsPresentation';

test.use({ channel: 'chrome' });
const year = new Date(Date.now() - 4 * 60 * 60 * 1000).getUTCFullYear();
const titles = ['Usuarios Totales','Admins de Parqueo','Parqueos Activos','Plazas Publicadas','Reservas Realizadas','Ingresos Comisiones','Tarifa de Servicio','Planes Contratados'];
function fixture(reportYear = year, zero = false): AdminAnalytics {
  const metric = (title: string, value: number) => ({ title, value: zero ? 0 : value, sublabel: 'Dato de la base de datos', icon: 'fa-solid fa-users', availability: 'available' as const });
  const unavailable = (title: string) => ({ title, value: null, sublabel: 'No existen registros suficientes para calcular este indicador.', icon: 'fa-solid fa-wallet', availability: 'unavailable' as const });
  return {
    generatedAt: `${year}-12-15T12:00:00.000Z`, timeZone:'America/La_Paz',
    kpis: { totalUsuarios:metric(titles[0],6), adminsParqueo:metric(titles[1],1), parqueosActivos:metric(titles[2],2), plazasPublicadas:metric(titles[3],7), reservasRealizadas:metric(titles[4],2), ingresosComisiones:unavailable(titles[5]), tarifaServicio:unavailable(titles[6]), planesContratados:unavailable(titles[7]) },
    chartData: { year:reportYear, points:['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'].map((month,index)=>({ month, ingresosComisiones:null, transacciones:zero?0:(reportYear===year?index:0) })) },
    networkInfo: { networkName:'ParkinGo',ocupacionGlobal:zero?null:0,sla:null,sistemaOperativoVersion:null },
  };
}
async function session(page: Page, role='SUPER_ADMIN') {
  await page.addInitScript(role=>{
    localStorage.setItem('parkingo_token','report-test');
    localStorage.setItem('auth-storage',JSON.stringify({state:{user:{id:'report-admin',firstName:'Admin',lastName:'Prueba',role,email:'admin@example.com'},token:'report-test',isAuthenticated:true},version:0}));
  },role);
}
async function api(page: Page, options:{zero?:boolean;fail?:boolean;delay?:number}={}) {
  const requestedYears:number[]=[];
  let total=6;
  let fail=options.fail??false;
  await page.route('http://localhost:3001/api/**',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/api/reports/general'){
      const selected=Number(url.searchParams.get('year')); requestedYears.push(selected);
      if(options.delay)await new Promise(resolve=>setTimeout(resolve,options.delay));
      if(fail)return route.fulfill({status:500,json:{message:'Base no disponible'}});
      const data=fixture(selected,options.zero);if(!options.zero)data.kpis.totalUsuarios.value=total;
      return route.fulfill({json:{success:true,data}});
    }
    return route.fulfill({json:[]});
  });
  return {requestedYears,setTotal:(value:number)=>{total=value;},recover:()=>{fail=false;}};
}

test('mantiene las ocho tarjetas originales y muestra valores reales sin mínimos inventados',async({page},testInfo)=>{
  await session(page);await api(page);await page.goto('/dashboard/admin/reports');
  for(const title of titles)await expect(page.locator('.kpi-header').getByText(title,{exact:true})).toBeVisible();
  await expect(page.locator('#kpi-total-users')).toHaveText('6');
  await expect(page.locator('#kpi-parking-admins')).toHaveText('1');
  await expect(page.locator('#kpi-active-parkings')).toHaveText('2');
  await expect(page.locator('#kpi-total-slots')).toHaveText('7');
  await expect(page.locator('#kpi-transactions')).toHaveText('2');
  for(const id of ['kpi-revenue','kpi-service-fees','kpi-plans-breakdown'])await expect(page.locator('#'+id)).toHaveText('No disponible');
  await expect(page.getByText(/SLA Garantizado 99.9%/)).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath('reports-desktop.png'),fullPage:true});
});

test('una base vacía muestra cero y no convierte datos inexistentes en importes',async({page})=>{
  await session(page);await api(page,{zero:true});await page.goto('/dashboard/admin/reports');
  for(const id of ['kpi-total-users','kpi-parking-admins','kpi-active-parkings','kpi-total-slots','kpi-transactions'])await expect(page.locator('#'+id)).toHaveText('0');
  await page.getByText('Ver datos del gráfico',{exact:true}).click();
  const rows=page.getByRole('table',{name:'Datos mensuales del reporte'}).getByRole('row');
  await expect(rows).toHaveCount(13);
  await expect(rows.nth(1)).toContainText('No disponible');
  await expect(rows.nth(1).getByRole('cell').last()).toHaveText('0');
});

test('muestra carga y error sin tarjetas de demostración y permite reintentar',async({page})=>{
  await session(page);const state=await api(page,{fail:true,delay:500});await page.goto('/dashboard/admin/reports');
  await expect(page.getByRole('status')).toContainText('Consultando indicadores reales');
  await expect(page.getByRole('alert')).toContainText('No se pudo consultar el reporte');
  await expect(page.locator('.kpi-value')).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Exportar Reporte/})).toBeDisabled();
  state.recover();await page.getByRole('button',{name:'Reintentar reporte'}).click();
  await expect(page.locator('#kpi-total-users')).toHaveText('6');
});

test('actualizar consulta de nuevo la API y cambia los indicadores',async({page})=>{
  await session(page);const state=await api(page);await page.goto('/dashboard/admin/reports');
  await expect(page.locator('#kpi-total-users')).toHaveText('6');state.setTotal(9);
  await page.getByRole('button',{name:'Actualizar reporte'}).click();
  await expect(page.locator('#kpi-total-users')).toHaveText('9');
});

test('el año y el período cambian los datos del gráfico sin cambiar los indicadores acumulados',async({page})=>{
  await session(page);const state=await api(page);await page.goto('/dashboard/admin/reports');
  await page.getByText('Ver datos del gráfico',{exact:true}).click();
  const table=page.getByRole('table',{name:'Datos mensuales del reporte'});
  await expect(table.getByRole('row').last().getByRole('cell').last()).toHaveText('11');
  await page.getByLabel('Año del gráfico').selectOption(String(year-1));
  await expect.poll(()=>state.requestedYears.includes(year-1)).toBe(true);
  await page.getByText('Ver datos del gráfico',{exact:true}).click();
  await expect(table.getByRole('row').last().getByRole('cell').last()).toHaveText('0');
  await page.getByLabel('Período del gráfico').selectOption('last6');
  await expect(table.getByRole('row')).toHaveCount(7);
  await expect(table.getByRole('row').nth(1)).toContainText('Jul');
  await expect(page.locator('#kpi-total-users')).toHaveText('6');
});

test('CSV descargado contiene los indicadores y no finge exportaciones Excel o PDF',async({page})=>{
  await session(page);await api(page,{zero:true});await page.goto('/dashboard/admin/reports');
  await page.getByRole('button',{name:/Exportar Reporte/}).click();
  const dialog=page.getByRole('dialog',{name:'Exportar Reportes Enterprise'});
  await expect(dialog.getByLabel('Formato de salida')).toHaveValue('Valores Separados por Comas (.csv)');
  await expect(dialog.getByRole('option',{name:'Archivo Excel (.xlsx)'})).toBeDisabled();
  const downloading=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Generar y Descargar'}).click();
  const download=await downloading;
  expect(download.suggestedFilename()).toBe(`parkingo-reporte-general-${year}.csv`);
  const path=await download.path();expect(path).not.toBeNull();
  const csv=await readFile(path!,'utf8');
  expect(csv).toContain('"Usuarios Totales";"0"');
  expect(csv).toContain('"Ingresos Comisiones";"No disponible"');
  expect(csv).toContain('"Ene";"No disponible";"0"');
  expect(csv).not.toMatch(/48.290|38.420|14.350/);
});

test('GENERAL_ADMIN también consulta los reportes reales',async({page})=>{
  await session(page,'GENERAL_ADMIN');await api(page);await page.goto('/dashboard/general-admin/reports');
  await expect(page.locator('#kpi-total-users')).toHaveText('6');
});

test('conductor no puede abrir reportes administrativos',async({page})=>{
  await session(page,'DRIVER');const state=await api(page);await page.goto('/dashboard/admin/reports');
  await expect(page).toHaveURL('/dashboard');expect(state.requestedYears).toHaveLength(0);
});

test('tarjetas y gráfico mantienen el diseño adaptable a móvil',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});await session(page);await api(page);await page.goto('/dashboard/admin/reports');
  await expect(page.locator('#kpi-total-users')).toHaveText('6');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  const grid=await page.locator('.admin-report-kpis').first().evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(' ').length);
  expect(grid).toBe(1);
  await page.screenshot({path:testInfo.outputPath('reports-mobile.png'),fullPage:true});
});

test('CSV y presentación distinguen cero de ausencia y no exportan fórmulas ejecutables',()=>{
  const report=fixture(year,true);
  expect(formatKpiValue(report.kpis.totalUsuarios)).toBe('0');
  expect(formatKpiValue(report.kpis.ingresosComisiones)).toBe('No disponible');
  report.kpis.totalUsuarios.sublabel='=HYPERLINK("example")';
  expect(generalAnalyticsCsv(report,'year')).toContain("'=HYPERLINK");
  report.generatedAt=`${year}-01-15T12:00:00Z`;
  expect(selectChartPoints(report,'last6')).toHaveLength(1);
});
