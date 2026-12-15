import { test, expect } from '@playwright/test';

test.use({ channel: 'chrome' });

const endpoint = '**/api/public/estacionamientos';
const fixture = {
  id: 'test-public', nombre: 'Parqueo de prueba API', direccion: 'Direccion de la API',
  latitud: -17.78, longitud: -63.18, fotos: [], totalEspacios: 6, espaciosDisponibles: 4,
  horarios: [{ dia: 'LUNES', horaInicio: '07:00', horaCierre: '23:00' }],
  tarifas: [{ modalidad: 'HORA', monto: 5 }, { modalidad: 'MES', monto: 350 }],
};

test('muestra datos de API, sin fotos inventadas, y filtra por tarifas reales', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: [fixture] }));
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await expect(catalog.getByRole('article')).toHaveCount(1);
  await expect(catalog.getByText(fixture.nombre)).toBeVisible();
  await expect(catalog.getByText('4 de 6 plazas libres')).toBeVisible();
  await expect(catalog.getByText('Foto no disponible')).toBeVisible();
  await expect(catalog.getByText('Bs. 5 / hora', { exact: true })).toBeVisible();
  await catalog.getByText('Ver horarios').click();
  await expect(catalog.getByText('Lunes: 07:00–23:00')).toBeVisible();
  await page.getByRole('button', { name: 'Por día', exact: true }).click();
  await expect(catalog.getByText('No hay parqueos que coincidan con los filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Mensual', exact: true }).click();
  await expect(catalog.getByText('Bs. 350 / mes', { exact: true })).toBeVisible();
});

test('catalogo vacio sin sustituirlo por ejemplos', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: [] }));
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await expect(catalog.getByText('Aún no hay parqueos aprobados para mostrar.')).toBeVisible();
  await expect(catalog.getByRole('article')).toHaveCount(0);
});

test('una foto rota usa la presentacion alternativa', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: [{ ...fixture, fotos: ['/uploads/no-existe.jpg'] }] }));
  await page.route('**/uploads/no-existe.jpg', route => route.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Catálogo de parqueos' }).getByText('Foto no disponible')).toBeVisible();
});

test('muestra error y permite recuperar el catalogo', async ({ page }) => {
  let available = false;
  await page.route(endpoint, route => available
    ? route.fulfill({ json: [fixture] }) : route.fulfill({ status: 503, json: { message: 'No disponible' } }));
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await expect(catalog.getByRole('alert')).toBeVisible();
  await expect(catalog.getByRole('article')).toHaveCount(0);
  available = true;
  await catalog.getByRole('button', { name: 'Reintentar' }).click();
  await expect(catalog.getByText(fixture.nombre)).toBeVisible();
});

test('la consulta publica real funciona sin token y conserva privados los endpoints internos', async ({ request }) => {
  const response = await request.get('http://localhost:3001/api/public/estacionamientos');
  expect(response.status()).toBe(200);
  const rows: unknown = await response.json();
  expect(Array.isArray(rows)).toBeTruthy();
  if (!Array.isArray(rows)) throw new Error('Respuesta de catalogo inesperada');
  const catalogRows: unknown[] = rows;
  for (const row of catalogRows) {
    if (typeof row !== 'object' || row === null) throw new Error('Parqueo no valido');
    expect(Object.keys(row).sort()).toEqual([
      'id', 'nombre', 'direccion', 'latitud', 'longitud', 'fotos', 'totalEspacios',
      'espaciosDisponibles', 'horarios', 'tarifas',
    ].sort());
  }
  const privateResponse = await request.get('http://localhost:3001/api/estacionamientos/catalogo');
  expect(privateResponse.status()).toBe(401);
});

test('la portada usa el backend real en escritorio y movil sin iniciar sesion', async ({ page }, testInfo) => {
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await expect(catalog.getByRole('article').first()).toBeVisible();
  await expect(catalog.getByText('DEMO LOCAL - Parqueo de pruebas', { exact: true })).toBeVisible();
  await catalog.scrollIntoViewIfNeeded();
  await catalog.screenshot({ path: testInfo.outputPath('public-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(catalog.getByRole('article').first()).toBeVisible();
  const width = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(width.page).toBeLessThanOrEqual(width.viewport + 1);
  await catalog.screenshot({ path: testInfo.outputPath('public-mobile.png') });
});

test('la carga es visible mientras espera la respuesta', async ({ page }) => {
  let release: () => void = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(endpoint, async route => { await pending; await route.fulfill({ json: [fixture] }); });
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await expect(catalog.getByRole('status')).toHaveText(/Cargando parqueos/);
  release();
  await expect(catalog.getByRole('article')).toHaveCount(1);
});

test('un fallo 401 publico no redirige al visitante al login ni envia tokens', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('parkingo_token', 'token-expirado-de-prueba'));
  await page.route(endpoint, route => {
    expect(route.request().headers()['authorization']).toBeUndefined();
    return route.fulfill({ status: 401, json: { message: 'No disponible' } });
  });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Catálogo de parqueos' }).getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL('http://localhost:5173/');
});
