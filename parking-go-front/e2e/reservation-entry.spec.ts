import { test, expect, type Page } from '@playwright/test';
import { postAuthPath, validParkingId } from '../src/modules/auth/domain/reservationNavigation';

test.use({ channel: 'chrome' });
const id = '11111111-2222-4333-8444-555555555555';
const spaceId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const user = { id: 'driver-test', email: 'conductor@example.com', firstName: 'Conductor', lastName: 'Prueba', role: 'DRIVER', roleId: 'role-driver', ci: 'PRUEBA01', status: 'ACTIVE', isVerified: true };
const publicParking = { id, nombre: 'Parqueo desde portada', direccion: 'Av. Prueba', latitud: -17.78, longitud: -63.18, fotos: [], totalEspacios: 1, espaciosDisponibles: 1, horarios: [], tarifas: [{ modalidad: 'HORA', monto: 5 }] };
const privateParking = { ...publicParking, zona: 'Centro', precioHora: 5, fotoPrincipal: null, tags: [], serviciosExtras: [], tenantId: 'tenant-test', espacios: [{ id: spaceId, codigoEspacio: 'A-1', tipo: 'AUTO', nivel: 'PB', estado: 'DISPONIBLE' }] };

async function mockApi(page: Page, options: { missing?: boolean; full?: boolean; noVehicle?: boolean; expired?: boolean; conflict?: boolean; role?: string } = {}) {
  await page.route('http://localhost:3001/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/public/estacionamientos') return route.fulfill({ json: options.missing ? [] : [{ ...publicParking, espaciosDisponibles: options.full ? 0 : 1 }] });
    if (path === '/api/auth/login' || path === '/api/auth/verify-otp') return route.fulfill({ json: { success: true, data: { token: 'test-token', user: { ...user, role: options.role ?? 'DRIVER' } } } });
    if (path === '/api/auth/register') return route.fulfill({ status: 201, json: { success: true, requiresVerification: true, data: { ...user } } });
    if (options.expired) return route.fulfill({ status: 401, json: { message: 'Sesión expirada' } });
    if (path === '/api/estacionamientos/catalogo') return route.fulfill({ json: options.missing ? [] : [{ ...privateParking, espaciosDisponibles: options.full ? 0 : 1, espacios: [{ ...privateParking.espacios[0], estado: options.full ? 'OCUPADO' : 'DISPONIBLE' }] }] });
    if (path === '/api/vehiculos/mis-vehiculos') return route.fulfill({ json: options.noVehicle ? [] : [{ id: 'vehicle-test', placa: 'DEMO123', modelo: 'Vehículo Demo', color: 'Gris', tipo: 'SEDAN', esPredeterminado: true }] });
    if (path === '/api/reservas/cotizar') return route.fulfill({ json: { estacionamientoNombre: publicParking.nombre, detallesEspacios: [], totalGeneral: 10 } });
    if (path === '/api/reservas' && route.request().method() === 'POST') return route.fulfill({ status: options.conflict ? 409 : 201, json: options.conflict ? { message: 'Espacio no disponible' } : { id: 'booking-test', codigoReserva: 'DEMO-TEST', total: 10, estado: 'PENDIENTE_PAGO', modalidad: 'HORA', estacionamientoId: id, estacionamientoNombre: publicParking.nombre, clienteNombre: 'Conductor Prueba', detalles: [], fechaCreacion: new Date().toISOString() } });
    return route.fulfill({ json: [] });
  });
}

async function session(page: Page, role = 'DRIVER') {
  await page.addInitScript(({ user, role }) => {
    localStorage.setItem('parkingo_token', 'test-token');
    localStorage.setItem('auth-storage', JSON.stringify({ state: { user: { ...user, role }, token: 'test-token', isAuthenticated: true }, version: 0 }));
  }, { user, role });
}

test('navegacion solo admite UUID y respeta rol sin aceptar retornos externos', () => {
  expect(validParkingId('https://otro-sitio.example')).toBeNull();
  expect(postAuthPath('DRIVER', 'https://otro-sitio.example')).toBe('/dashboard');
  expect(postAuthPath('SUPER_ADMIN', id)).toBe('/dashboard/admin');
  expect(postAuthPath('conductor', id)).toBe(`/dashboard?reservar=${id}`);
});

test('portada a detalle a login mantiene la seleccion y abre el formulario existente', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('article', { name: publicParking.nombre }).getByRole('link', { name: 'Ver detalle y reservar' }).click();
  await expect(page).toHaveURL(`/parqueos/${id}`);
  await expect(page.getByRole('heading', { name: publicParking.nombre })).toBeVisible();
  await page.getByRole('link', { name: 'Reservar este parqueo', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`parkingId=${id}`));
  await page.locator('#login-email').fill(user.email);
  await page.locator('#login-password').fill('ClaveDePrueba123!');
  await page.getByRole('button', { name: /Ingresar a ParkinGo/ }).click();
  await expect(page.getByRole('dialog', { name: 'Reservar parqueo' })).toBeVisible();
  await expect(page.getByRole('dialog').getByText(publicParking.nombre, { exact: true })).toBeVisible();
});

test('un visitante que abre la ruta de reserva conserva el ID al pedir sesion', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/dashboard?reservar=${id}`);
  await expect(page).toHaveURL(`/auth?mode=login&parkingId=${id}`);
});

test('detalle respeta cuentas administrativas y no ofrece reserva', async ({ page }) => {
  await session(page, 'SUPER_ADMIN'); await mockApi(page);
  await page.goto(`/parqueos/${id}`);
  await expect(page.getByText(/requieren una cuenta de conductor/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reservar este parqueo', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Ir a mi panel' })).toHaveAttribute('href', '/dashboard/admin');
});

test('conductor con sesion abre reserva y puede cerrarla sin crear nada', async ({ page }) => {
  await session(page); await mockApi(page);
  await page.goto(`/parqueos/${id}`);
  await page.getByRole('link', { name: 'Reservar este parqueo', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Reservar parqueo' });
  await expect(dialog).toBeVisible();
  await dialog.getByTitle('Cerrar ventana').click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL('/dashboard');
});

test('revalida la seleccion retirada sin abrir una reserva inexistente', async ({ page }) => {
  await session(page); await mockApi(page, { missing: true });
  await page.goto(`/dashboard?reservar=${id}`);
  await expect(page.getByText('El parqueo ya no está disponible en el catálogo.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('parqueo lleno no permite continuar desde detalle ni desde URL directa', async ({ page }) => {
  await session(page); await mockApi(page, { full: true });
  await page.goto(`/parqueos/${id}`);
  await expect(page.getByText(/No es posible iniciar una reserva/)).toBeVisible();
  await page.goto(`/dashboard?reservar=${id}`);
  await expect(page.getByText('El parqueo no tiene plazas disponibles o una tarifa por hora o día habilitada.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('sin vehiculo mantiene el parqueo y ofrece agregarlo', async ({ page }) => {
  await session(page); await mockApi(page, { noVehicle: true });
  await page.goto(`/dashboard?reservar=${id}`);
  await expect(page.getByRole('button', { name: 'Ir a Mis Vehículos' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('sesion expirada conserva el parqueo al regresar al login', async ({ page }) => {
  await session(page); await mockApi(page, { expired: true });
  await page.goto(`/dashboard?reservar=${id}`);
  await expect(page).toHaveURL(`/auth?mode=login&parkingId=${id}`);
});

test('detalle en movil sin desbordamiento', async ({ page }, testInfo) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/parqueos/${id}`);
  await expect(page.getByRole('heading', { name: publicParking.nombre })).toBeVisible();
  const titleBox = await page.getByRole('heading', { name: publicParking.nombre }).boundingBox();
  expect(titleBox?.y).toBeGreaterThan(100);
  await page.screenshot({ path: testInfo.outputPath('detail-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});

test('registro y verificacion OTP vuelven al parqueo seleccionado', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/parqueos/${id}`);
  await page.getByRole('link', { name: 'Crear cuenta de conductor' }).click();
  await page.locator('#reg-fullname').fill('Conductor Prueba');
  await page.locator('#reg-email').fill(user.email);
  await page.locator('#reg-password').fill('ClaveDePrueba123!');
  await page.locator('#reg-birthdate').fill('1995-05-10');
  await page.locator('#reg-ci-number').fill('1234567');
  await page.locator('#reg-terms').check();
  await page.getByRole('button', { name: /Crear mi Cuenta en ParkinGo/ }).click();
  const otp = page.getByRole('dialog');
  await expect(otp).toBeVisible();
  const inputs = otp.locator('input');
  for (let i = 0; i < 6; i++) await inputs.nth(i).fill('1');
  // El modal verifica automaticamente al completar los seis digitos.
  await expect(page.getByRole('dialog', { name: 'Reservar parqueo' })).toBeVisible();
  await expect(page).toHaveURL(`/dashboard?reservar=${id}`);
});

test('confirma con la API existente y limpia la seleccion tras el exito', async ({ page }) => {
  await session(page); await mockApi(page);
  await page.goto(`/dashboard?reservar=${id}`);
  const dialog = page.getByRole('dialog', { name: 'Reservar parqueo' });
  await expect(dialog).toBeVisible();
  const sent = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/reservas');
  await dialog.getByRole('button', { name: /Emitir Boleta y Reservar/ }).click();
  const body: unknown = (await sent).postDataJSON();
  expect(body).toMatchObject({ estacionamientoId: id, espacios: [{ espacioId: spaceId, vehiculoId: 'vehicle-test' }] });
  await expect(page).toHaveURL('/dashboard');
  await expect(dialog).toHaveCount(0);
});

test('rechazo del servidor no muestra exito ni pierde la seleccion', async ({ page }) => {
  await session(page); await mockApi(page, { conflict: true });
  await page.goto(`/dashboard?reservar=${id}`);
  const dialog = page.getByRole('dialog', { name: 'Reservar parqueo' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /Emitir Boleta y Reservar/ }).click();
  await expect(page.locator('#toast-container .toast-error').getByText('Espacio no disponible', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(`/dashboard?reservar=${id}`);
  await expect(dialog).toBeVisible();
});

test('si la plaza se ocupa despues de abrir el formulario no envia una reserva', async ({ page }) => {
  await session(page); await mockApi(page);
  let submitted = false;
  page.on('request', request => { if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/reservas') submitted = true; });
  await page.goto(`/dashboard?reservar=${id}`);
  const dialog = page.getByRole('dialog', { name: 'Reservar parqueo' });
  await expect(dialog).toBeVisible();
  await page.route('http://localhost:3001/api/estacionamientos/catalogo', route => route.fulfill({ json: [{ ...privateParking, espaciosDisponibles: 0, espacios: [{ ...privateParking.espacios[0], estado: 'OCUPADO' }] }] }));
  await dialog.getByRole('button', { name: /Emitir Boleta y Reservar/ }).click();
  await expect(page.getByText('El parqueo no tiene plazas disponibles o una tarifa por hora o día habilitada.')).toBeVisible();
  expect(submitted).toBe(false);
});
