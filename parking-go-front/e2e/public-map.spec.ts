import { test, expect } from '@playwright/test';

test.use({ channel: 'chrome' });
const endpoint = '**/api/public/estacionamientos';
const base = {
  direccion: 'Av. Central', latitud: -17.7833, longitud: -63.188, fotos: [],
  totalEspacios: 6, espaciosDisponibles: 4,
  horarios: [{ dia: 'LUNES', horaInicio: '07:00', horaCierre: '23:00' }],
  tarifas: [{ modalidad: 'HORA', monto: 5 }],
};
const near = { ...base, id: 'near', nombre: 'Parqueo Cercano' };
const far = { ...base, id: 'far', nombre: 'Parqueo Lejano', latitud: -17.9, espaciosDisponibles: 0, tarifas: [{ modalidad: 'DIA', monto: 30 }] };

test.beforeEach(async ({ page }) => {
  // Las pruebas de interaccion no dependen del proveedor externo de mapas.
  await page.route('https://*.tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64'),
  }));
});

test('comparte busqueda, modalidad y disponibilidad entre mapa y tarjetas', async ({ page }) => {
  let calls = 0;
  await page.route(endpoint, route => { calls++; return route.fulfill({ json: [far, near] }); });
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  const map = page.getByRole('region', { name: 'Mapa de parqueos', exact: true });
  await expect(catalog.getByRole('article')).toHaveCount(2);
  await expect(map.locator('.public-map-marker')).toHaveCount(2);
  expect(calls).toBe(1);
  await map.getByRole('checkbox', { name: 'Solo con plazas libres' }).check();
  await expect(catalog.getByRole('article')).toHaveCount(1);
  await expect(map.locator('.public-map-marker')).toHaveCount(1);
  await expect(catalog.getByRole('checkbox', { name: 'Solo con plazas libres' })).toBeChecked();
  await map.getByRole('button', { name: 'Limpiar filtros' }).click();
  await catalog.getByRole('searchbox').fill('lejano');
  await expect(map.getByRole('searchbox')).toHaveValue('lejano');
  await expect(catalog.getByRole('article', { name: far.nombre })).toBeVisible();
  await expect(map.locator('.public-map-marker')).toHaveCount(1);
  await map.getByRole('searchbox').fill('');
  await map.getByRole('combobox').selectOption('DIA');
  await expect(catalog.getByRole('combobox')).toHaveValue('DIA');
  await expect(catalog.getByRole('article')).toHaveCount(1);
  await expect(map.locator('.public-map-marker[title="Parqueo Lejano"]')).toBeVisible();
});

test('selecciona desde marcador o tarjeta y no mantiene detalles fuera del filtro', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: [near, far] }));
  await page.goto('/');
  const map = page.getByRole('region', { name: 'Mapa de parqueos', exact: true });
  const details = map.getByRole('complementary');
  await map.locator('.public-map-marker[title="Parqueo Cercano"]').click();
  await expect(details.getByRole('heading', { name: near.nombre })).toBeVisible();
  await expect(details.getByText('Bs. 5 / hora', { exact: true })).toBeVisible();
  await expect(details.getByText('Lunes: 07:00–23:00')).toBeVisible();
  await map.getByRole('combobox').selectOption('DIA');
  await expect(details.getByRole('heading', { name: near.nombre })).toHaveCount(0);
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await catalog.getByRole('article', { name: far.nombre }).getByRole('button', { name: 'Ver en mapa' }).click();
  await expect(details.getByRole('heading', { name: far.nombre })).toBeVisible();
});

test('ordena por distancia solo al solicitar ubicacion y permite desactivarla', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: near.latitud, longitude: near.longitud });
  await page.route(endpoint, route => route.fulfill({ json: [far, near] }));
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  const map = page.getByRole('region', { name: 'Mapa de parqueos', exact: true });
  await expect(catalog.getByRole('article').first()).toHaveAttribute('aria-label', far.nombre);
  await expect(catalog.getByText(/aprox\./)).toHaveCount(0);
  await catalog.getByRole('button', { name: 'Cerca de mí' }).click();
  await expect(catalog.getByRole('article').first()).toHaveAttribute('aria-label', near.nombre);
  await expect(catalog.getByText('0 m aprox.')).toBeVisible();
  await expect(map.getByRole('button', { name: 'Desactivar cercanía' })).toHaveAttribute('aria-pressed', 'true');
  await map.getByRole('button', { name: 'Desactivar cercanía' }).click();
  await expect(catalog.getByRole('article').first()).toHaveAttribute('aria-label', far.nombre);
  await expect(catalog.getByText('0 m aprox.')).toHaveCount(0);
});

test('ubicacion denegada conserva resultados sin distancias ficticias', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) => error({ code: 1, message: 'Permiso denegado', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) } });
  });
  await page.route(endpoint, route => route.fulfill({ json: [near, far] }));
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  await catalog.getByRole('button', { name: 'Cerca de mí' }).click();
  await expect(catalog.getByRole('alert')).toHaveText(/No pudimos obtener tu ubicación/);
  await expect(catalog.getByRole('article')).toHaveCount(2);
  await expect(catalog.getByText(/aprox\./)).toHaveCount(0);
});

test('coordenadas invalidas no generan marcadores y los filtros vacios no inventan puntos', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: [near, { ...far, latitud: 999 }] }));
  await page.goto('/');
  const catalog = page.getByRole('region', { name: 'Catálogo de parqueos' });
  const map = page.getByRole('region', { name: 'Mapa de parqueos', exact: true });
  await expect(catalog.getByRole('article')).toHaveCount(2);
  await expect(map.locator('.public-map-marker')).toHaveCount(1);
  await expect(map.getByText(/Algunos parqueos no tienen una ubicación válida/)).toBeVisible();
  await map.getByRole('searchbox').fill('inexistente');
  await expect(catalog.getByRole('article')).toHaveCount(0);
  await expect(map.locator('.public-map-marker')).toHaveCount(0);
  await expect(map.getByText('No hay parqueos con ubicación válida que coincidan con los filtros.')).toBeVisible();
});

test('el mapa maneja error de API y vuelve a cargar sin sesion', async ({ page }) => {
  let fail = true;
  await page.route(endpoint, route => fail ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [near] }));
  await page.goto('/');
  const map = page.getByRole('region', { name: 'Mapa de parqueos', exact: true });
  await expect(map.getByRole('alert')).toBeVisible();
  await expect(map.locator('.public-map-marker')).toHaveCount(0);
  fail = false;
  await map.getByRole('button', { name: 'Reintentar mapa' }).click();
  await expect(map.locator('.public-map-marker')).toHaveCount(1);
});

test('mapa real y ficha funcionan en escritorio y movil', async ({ page }, testInfo) => {
  await page.goto('/');
  const map = page.getByRole('region', { name: 'Mapa de parqueos', exact: true });
  await expect(map.locator('.public-map-marker').first()).toBeVisible();
  await map.locator('.public-map-marker[title="DEMO LOCAL - Parqueo de pruebas"]').click();
  await expect(map.getByRole('complementary').getByRole('heading', { name: 'DEMO LOCAL - Parqueo de pruebas' })).toBeVisible();
  await map.screenshot({ path: testInfo.outputPath('map-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(map.locator('.public-map-marker').first()).toBeVisible();
  await map.screenshot({ path: testInfo.outputPath('map-mobile.png') });
  const size = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(size.width).toBeLessThanOrEqual(size.viewport + 1);
});
