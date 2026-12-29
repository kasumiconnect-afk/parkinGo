import { test, expect, type Page } from '@playwright/test';

test.use({ channel: 'chrome' });
const parkingId = '11111111-2222-4333-8444-555555555555';
const spaceId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const operator = { id: 'operator-test', role: 'PARKING_OPERATOR', firstName: 'Operador', lastName: 'Demo', email: 'operator@example.com', status: 'ACTIVE', isVerified: true };
const parking = { id: parkingId, nombre: 'Parqueo del operador', direccion: 'Avenida Demo' };

async function login(page: Page, role = 'PARKING_OPERATOR') {
  await page.addInitScript(({ operator, role }) => {
    localStorage.setItem('parkingo_token', 'test-token');
    localStorage.setItem('auth-storage', JSON.stringify({ state: { user: { ...operator, role }, token: 'test-token', isAuthenticated: true }, version: 0 }));
  }, { operator, role });
}

async function api(page: Page, options: { unassigned?: boolean; error?: boolean; rejected?: boolean; movementError?: boolean; empty?: boolean } = {}) {
  let estado = 'PENDIENTE_PAGO';
  const movimientos: Array<{ id: string; tipoMovimiento: string; fechaHora: string }> = [];
  let catalogReads = 0;
  let movementCalls = 0;
  let createCalls = 0;
  let created = true;
  const boleta = () => ({
    id: 'reserva-demo', codigoReserva: 'TKT-DEMO', qrToken: 'TKT-DEMO', estado, total: 10, modalidad: 'HORA',
    estacionamientoId: parkingId, estacionamientoNombre: parking.nombre, estacionamientoDireccion: parking.direccion,
    clienteId: 'driver-test', clienteNombre: 'Cliente Demo', clienteEmail: 'cliente@example.com', fechaCreacion: new Date().toISOString(),
    detalles: [{ id: 'detalle-demo', espacioId: spaceId, codigoEspacio: 'A-1', vehiculoPlaca: 'DEMO123', tipoEspacio: 'AUTO', inicioReserva: new Date().toISOString(), finReserva: new Date(Date.now() + 7200000).toISOString(), precioUnitarioAplicado: 5, subtotal: 10, serviciosExtras: [], movimientos }],
  });
  await page.route('http://localhost:3001/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const payload = request.method() === 'GET' ? {} : request.postDataJSON() as Record<string, unknown>;
    if (path.endsWith('/operador/asignado')) return route.fulfill({ status: options.error ? 500 : 200, json: options.error ? { message: 'Error' } : options.unassigned ? null : parking });
    if (path === `/api/reservas/estacionamiento/${parkingId}`) return route.fulfill({ json: options.empty || !created ? [] : [boleta()] });
    if (path === '/api/reservas/verificar-acceso') return route.fulfill({ json: {
      valido: !options.rejected && estado !== 'COMPLETADA', mensaje: options.rejected ? 'No tienes autorización sobre esta reserva.' : estado === 'COMPLETADA' ? 'Salida registrada. Plaza liberada.' : 'Ticket válido',
      reservaId: 'reserva-demo', codigoReserva: 'TKT-DEMO', detalleReservacionId: 'detalle-demo', clienteNombre: 'Cliente Demo', espacioCodigo: 'A-1', vehiculoPlaca: 'DEMO123',
      estadoReserva: estado, metodoPago: 'EFECTIVO', montoTotal: 10, requiereCobroEfectivo: estado === 'PENDIENTE_PAGO', estadoPago: estado === 'PENDIENTE_PAGO' ? 'PENDIENTE' : 'COMPLETADO', siguienteAccion: estado === 'EN_CURSO' ? 'SALIDA' : 'ENTRADA',
    } });
    if (path.endsWith('/confirmar-pago')) { estado = 'CONFIRMADA'; return route.fulfill({ json: boleta() }); }
    if (path === '/api/reservas/movimiento') {
      movementCalls++;
      if (options.movementError) return route.fulfill({ status: 409, json: { message: 'Otro operador ya registró el movimiento.' } });
      estado = payload.tipoMovimiento === 'ENTRADA' ? 'EN_CURSO' : 'COMPLETADA';
      movimientos.push({ id: String(movimientos.length + 1), tipoMovimiento: String(payload.tipoMovimiento), fechaHora: new Date().toISOString() });
      return route.fulfill({ json: boleta() });
    }
    const available = estado === 'COMPLETADA' || !created ? 1 : 0;
    const catalog = { ...parking, latitud: -17.78, longitud: -63.18, fotos: [], totalEspacios: 1, espaciosDisponibles: available, horarios: [], tarifas: [{ modalidad: 'HORA', monto: 5 }] };
    if (path === '/api/public/estacionamientos') { catalogReads++; return route.fulfill({ json: [catalog] }); }
    if (path === '/api/estacionamientos/catalogo') return route.fulfill({ json: [{ ...catalog, precioHora: 5, zona: 'Centro', serviciosExtras: [], espacios: [{ id: spaceId, codigoEspacio: 'A-1', tipo: 'AUTO', nivel: 'PB', estado: available ? 'DISPONIBLE' : 'RESERVADO' }] }] });
    if (path === '/api/vehiculos/mis-vehiculos') return route.fulfill({ json: [{ id: 'vehicle-test', placa: 'DEMO123', modelo: 'Vehículo Demo', color: 'Gris', tipo: 'SEDAN', esPredeterminado: true }] });
    if (path === '/api/reservas/cotizar') return route.fulfill({ json: { estacionamientoNombre: parking.nombre, detallesEspacios: [], totalGeneral: 10 } });
    if (path === '/api/reservas' && request.method() === 'POST') { created = true; createCalls++; return route.fulfill({ status: 201, json: boleta() }); }
    if (path === '/api/reservas/mis-reservas') return route.fulfill({ json: created ? [boleta()] : [] });
    return route.fulfill({ json: [] });
  });
  return { get estado() { return estado; }, get catalogReads() { return catalogReads; }, get movementCalls() { return movementCalls; }, get createCalls() { return createCalls; }, reset() { created = false; } };
}

async function openScanner(page: Page) {
  await page.goto('/dashboard/operator/reservas');
  await page.getByRole('button', { name: 'Validar A-1', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Control de acceso en garita' });
  await expect(dialog.getByPlaceholder(/Código de reserva/)).toHaveValue('TKT-DEMO');
  await dialog.getByRole('button', { name: /Validar$/ }).click();
  return dialog;
}

test('operador cobra, registra entrada y salida, y la lista refleja estados del servidor', async ({ page }) => {
  await login(page); const state = await api(page);
  const dialog = await openScanner(page);
  await expect(dialog.getByRole('button', { name: /Registrar ENTRADA/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: /Confirmar Cobro/ }).click();
  await dialog.getByRole('button', { name: /Registrar ENTRADA/ }).click();
  await expect(page.getByRole('article', { name: 'TKT-DEMO' })).toContainText('EN_CURSO');
  await dialog.getByRole('button', { name: /Registrar SALIDA/ }).click();
  await expect(page.getByRole('article', { name: 'TKT-DEMO' })).toContainText('COMPLETADA');
  await expect(dialog.getByRole('button', { name: /Registrar SALIDA/ })).toHaveCount(0);
  expect(state.movementCalls).toBe(2);
});

test('operador sin parqueo no consulta reservas ni ofrece la garita', async ({ page }) => {
  await login(page); await api(page, { unassigned: true });
  await page.goto('/dashboard/operator/reservas');
  await expect(page.getByText(/No tienes un parqueo asignado/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Validar ticket/ })).toHaveCount(0);
});

test('un fallo de asignación muestra error y permite reintentar', async ({ page }) => {
  await login(page); await api(page, { error: true });
  await page.goto('/dashboard/operator/reservas');
  await expect(page.getByRole('alert')).toContainText('No se pudo consultar');
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
});

test('reserva ajena rechazada no permite cobros ni movimientos', async ({ page }) => {
  await login(page); const state = await api(page, { rejected: true });
  const dialog = await openScanner(page);
  await expect(dialog.getByText('No tienes autorización sobre esta reserva.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Registrar ENTRADA|Confirmar Cobro/ })).toHaveCount(0);
  expect(state.movementCalls).toBe(0);
});

test('un conflicto del servidor no muestra entrada exitosa', async ({ page }) => {
  await login(page); const state = await api(page, { movementError: true });
  page.on('dialog', d => d.accept());
  const dialog = await openScanner(page);
  await dialog.getByRole('button', { name: /Confirmar Cobro/ }).click();
  await dialog.getByRole('button', { name: /Registrar ENTRADA/ }).click();
  await expect.poll(() => state.movementCalls).toBe(1);
  await expect(dialog.getByRole('button', { name: /Registrar SALIDA/ })).toHaveCount(0);
  expect(state.estado).toBe('CONFIRMADA');
});

test('conductor no accede al panel del operador', async ({ page }) => {
  await login(page, 'DRIVER'); await api(page);
  await page.goto('/dashboard/operator/reservas');
  await expect(page).toHaveURL('/dashboard');
  await expect(page.getByRole('heading', { name: 'Reservas y control de acceso' })).toHaveCount(0);
});

test('panel de operador en móvil presenta reservas sin desbordamiento', async ({ page }, testInfo) => {
  await login(page); await api(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard/operator/reservas');
  await expect(page.getByRole('article', { name: 'TKT-DEMO' })).toBeVisible();
  await expect.poll(async () => (await page.locator('.main-wrapper').boundingBox())?.x).toBe(0);
  const titleBox = await page.getByRole('heading', { name: 'Reservas y control de acceso' }).boundingBox();
  expect(titleBox?.width).toBeGreaterThan(280);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.screenshot({ path: testInfo.outputPath('operator-mobile.png'), fullPage: true });
});

test('parqueo sin reservas muestra estado vacío', async ({ page }) => {
  await login(page); await api(page, { empty: true });
  await page.goto('/dashboard/operator/reservas');
  await expect(page.getByRole('heading', { name: 'Todavía no hay reservas', exact: true })).toBeVisible();
});
