import { test, expect, type Page } from '@playwright/test';

test.use({ channel: 'chrome' });
const id = '11111111-2222-4333-8444-555555555555';
const user = { id: 'user-demo', role: 'DRIVER', email: 'demo@example.com', firstName: 'Usuario', lastName: 'Demo', ci: 'DEMO', status: 'ACTIVE', isVerified: true };
const parking = { id, nombre: 'Parqueo real de prueba', direccion: 'Av. Prueba', latitud: -17.78, longitud: -63.18, fotos: [], totalEspacios: 2, espaciosDisponibles: 2, horarios: [], tarifas: [{ modalidad: 'HORA', monto: 5 }] };
const qr = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK9sAAAAASUVORK5CYII=';

async function session(page: Page, role = 'DRIVER', userId = user.id) {
  await page.addInitScript(({ user, role, userId }) => {
    localStorage.setItem('parkingo_token', 'session-test');
    localStorage.setItem('auth-storage', JSON.stringify({ state: { user: { ...user, role, id: userId }, isAuthenticated: true, token: 'session-test' }, version: 0 }));
  }, { user, role, userId });
}

async function api(page: Page, options: { challenge?: boolean; expired?: boolean; reviewError?: boolean; enabled?: boolean } = {}) {
  let enabled = options.enabled ?? false;
  let setupCount = 0;
  let posts = 0;
  let reviewReads = 0;
  const items: Array<{ id: string; autor: string; puntaje: number; comentario: string; fechaCreado: string }> = [];
  await page.route('http://localhost:3001/api/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const payload = req.method() === 'GET' ? {} : req.postDataJSON() as Record<string, unknown>;
    if (path === '/api/public/estacionamientos') return route.fulfill({ json: [parking] });
    if (path.endsWith('/calificaciones') && path.startsWith('/api/public/')) {
      reviewReads++;
      expect(req.headers().authorization).toBeUndefined();
      return route.fulfill({ status: options.reviewError ? 500 : 200, json: options.reviewError ? { message: 'Error temporal' } : { promedio: items.length ? 4 : 0, total: items.length, items } });
    }
    if (path === '/api/calificaciones' && req.method() === 'POST') {
      posts++;
      items.push({ id: 'review-new', autor: 'Usuario', puntaje: Number(payload.puntaje), comentario: String(payload.comentario), fechaCreado: '2026-12-14T12:00:00Z' });
      return route.fulfill({ status: 201, json: { id: 'review-new', estacionamientoId: id, ...payload } });
    }
    if (path === '/api/auth/login') return route.fulfill({ json: options.challenge ? { success: true, requiresTwoFactor: true, data: { challengeToken: 'temporary-challenge' } } : { success: true, data: { token: 'final-session', user } } });
    if (path === '/api/auth/2fa/verify') return route.fulfill({ status: options.expired || payload.code !== '123456' ? 400 : 200, json: options.expired || payload.code !== '123456' ? { message: options.expired ? 'El desafío 2FA ha expirado. Inicia sesión nuevamente.' : 'Código inválido o vencido.' } : { success: true, data: { token: 'final-session', user: { ...user, role: 'SUPER_ADMIN', twoFactorEnabled: true } } } });
    if (path.startsWith('/api/usuarios/')) return route.fulfill({ json: { data: { user: { ...user, twoFactorEnabled: enabled } } } });
    if (path === '/api/auth/2fa/setup') { setupCount++; return route.fulfill({ json: { success: true, data: { secret: 'TEST-SECRET-ONLY', otpAuthUrl: 'otpauth://totp/Test', qrCodeDataUrl: qr } } }); }
    if (path === '/api/auth/2fa/enable' || path === '/api/auth/2fa/disable') {
      const valid = payload.code === '123456' && (!path.endsWith('disable') || payload.password === 'CurrentPassword!');
      if (valid) enabled = path.endsWith('enable');
      return route.fulfill({ status: valid ? 200 : 400, json: valid ? { success: true, data: { twoFactorEnabled: enabled } } : { message: 'Código o contraseña incorrectos.' } });
    }
    return route.fulfill({ json: [] });
  });
  return { get posts() { return posts; }, get reviewReads() { return reviewReads; }, get setupCount() { return setupCount; }, get enabled() { return enabled; } };
}

test('favoritos sobreviven a la recarga y el filtro se comparte entre lista y mapa', async ({ page }) => {
  await api(page); await page.goto('/');
  const card = page.getByRole('article', { name: parking.nombre });
  await card.getByRole('button', { name: `Guardar en favoritos: ${parking.nombre}` }).click();
  await page.reload();
  await expect(card.getByRole('button', { name: `Quitar de favoritos: ${parking.nombre}` })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Solo favoritos en lista').check();
  await expect(page.getByLabel('Solo favoritos en mapa')).toBeChecked();
  await card.getByRole('button', { name: `Quitar de favoritos: ${parking.nombre}` }).click();
  await expect(card).toHaveCount(0);
});

test('favoritos de invitado y de otra cuenta quedan separados', async ({ page }) => {
  await api(page); await page.goto('/');
  await page.getByRole('button', { name: `Guardar en favoritos: ${parking.nombre}` }).click();
  await session(page, 'DRIVER', 'another-user');
  await page.reload();
  await expect(page.getByRole('button', { name: `Guardar en favoritos: ${parking.nombre}` })).toBeVisible();
  await page.getByRole('button', { name: `Guardar en favoritos: ${parking.nombre}` }).click();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('parkingo-favorites:')).length)).toBe(2);
});

test('favoritos con datos dañados no rompen la portada', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('parkingo-favorites:v1:guest', '{invalid'));
  await api(page); await page.goto('/');
  await expect(page.getByRole('button', { name: `Guardar en favoritos: ${parking.nombre}` })).toBeVisible();
});

test('almacenamiento bloqueado informa que no pudo guardar favoritos', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); }; });
  await api(page); await page.goto('/');
  await page.getByRole('button', { name: `Guardar en favoritos: ${parking.nombre}` }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'No se pudieron guardar los favoritos' })).toBeVisible();
});

test('reseñas públicas vacías no inventan puntajes ni permiten publicar sin sesión', async ({ page }) => {
  await api(page); await page.goto(`/parqueos/${id}`);
  const panel = page.getByRole('region', { name: 'Reseñas del parqueo' });
  await expect(panel.getByText('Aún no hay reseñas para este parqueo.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Publicar reseña' })).toHaveCount(0);
});

test('conductor publica reseña por la API existente y se actualiza el resumen', async ({ page }) => {
  await session(page); const state = await api(page); await page.goto(`/parqueos/${id}`);
  await page.getByLabel('Puntaje de la reseña').selectOption('4');
  await page.getByLabel('Tu reseña', { exact: true }).fill('Buena atención y espacio cómodo.');
  await page.getByRole('button', { name: 'Publicar reseña' }).click();
  await expect(page.getByText('Reseña publicada.', { exact: true })).toBeVisible();
  await expect(page.getByText('4 / 5 · 1 opiniones')).toBeVisible();
  expect(state.posts).toBe(1); expect(state.reviewReads).toBeGreaterThan(1);
});

test('administrador consulta reseñas sin formulario de conductor', async ({ page }) => {
  await session(page, 'SUPER_ADMIN'); await api(page); await page.goto(`/parqueos/${id}`);
  await expect(page.getByText('Solo las cuentas de conductor pueden publicar reseñas.')).toBeVisible();
  await expect(page.getByLabel('Tu reseña', { exact: true })).toHaveCount(0);
});

test('error de reseñas conserva el detalle y ofrece reintento', async ({ page }) => {
  await api(page, { reviewError: true }); await page.goto(`/parqueos/${id}`);
  await expect(page.getByRole('heading', { name: parking.nombre })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reintentar reseñas' })).toBeVisible();
});

test('contacto usa Gmail indicado y los planes llevan al registro del rol correcto', async ({ page }) => {
  await api(page); await page.goto('/');
  await expect(page.getByRole('link', { name: 'Escribir a keiker311@gmail.com' })).toHaveAttribute('href', /^mailto:keiker311@gmail.com\?subject=/);
  await page.getByRole('link', { name: 'Registrar parqueo comercial', exact: true }).click();
  await expect(page).toHaveURL('/auth?mode=register&role=admin');
  await expect(page.locator('input[name="reg_role"][value="admin"]')).toBeChecked();
  await page.goto('/');
  await page.getByRole('link', { name: 'Registrar espacio particular', exact: true }).click();
  await expect(page.locator('input[name="reg_role"][value="anfitrion"]')).toBeChecked();
});

async function challenge(page: Page) {
  await page.goto('/auth?mode=login');
  await page.locator('#login-email').fill('admin@example.com');
  await page.locator('#login-password').fill('TestPassword123!');
  await page.getByRole('button', { name: /Ingresar a ParkinGo/ }).click();
  await expect(page.getByRole('heading', { name: 'Verificación en dos pasos' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('parkingo_token'))).toBeNull();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('temporary-challenge');
}

test('login 2FA no crea sesión antes del código y admite corregir un código inválido', async ({ page }) => {
  await api(page, { challenge: true }); await challenge(page);
  await page.getByLabel('Código de autenticación', { exact: true }).fill('000000');
  await page.getByRole('button', { name: 'Verificar código', exact: true }).click();
  await expect(page.getByText('Código inválido o vencido.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('parkingo_token'))).toBeNull();
  await page.getByLabel('Código de autenticación', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Verificar código', exact: true }).click();
  await expect(page).toHaveURL('/dashboard/admin');
  expect(await page.evaluate(() => localStorage.getItem('parkingo_token'))).toBe('final-session');
});

test('desafío vencido permite volver al login sin guardar token temporal', async ({ page }) => {
  await api(page, { challenge: true, expired: true }); await challenge(page);
  await page.getByLabel('Código de autenticación', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Verificar código', exact: true }).click();
  await expect(page.getByText(/El desafío 2FA ha expirado/)).toBeVisible();
  await page.getByRole('button', { name: 'Volver al inicio de sesión' }).click();
  await expect(page.locator('#login-password')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('parkingo_token'))).toBeNull();
});

test('cambiar de cuenta a una con 2FA limpia la sesión anterior antes de verificar', async ({ page }) => {
  await session(page, 'DRIVER'); await api(page, { challenge: true });
  await page.goto('/auth?mode=login');
  await page.locator('#login-email').fill('admin@example.com');
  await page.locator('#login-password').fill('TestPassword123!');
  await page.getByRole('button', { name: /Ingresar a ParkinGo/ }).click();
  await expect(page.getByRole('heading', { name: 'Verificación en dos pasos' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('parkingo_token'))).toBeNull();
});

test('configuración 2FA requiere acción explícita, confirma código y permite desactivar', async ({ page }) => {
  await session(page, 'SUPER_ADMIN'); const state = await api(page); await page.goto('/dashboard/admin/profile');
  const panel = page.getByRole('region', { name: 'Seguridad de la cuenta' });
  await expect(panel.getByText('Desactivado', { exact: true })).toBeVisible();
  expect(state.setupCount).toBe(0);
  await panel.getByRole('button', { name: 'Configurar segundo factor' }).click();
  await expect(panel.getByAltText('QR para configurar la aplicación autenticadora')).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('TEST-SECRET-ONLY');
  await panel.getByLabel('Código para configurar 2FA').fill('000000');
  await panel.getByRole('button', { name: 'Confirmar activación' }).click();
  await expect(panel.getByText('Código o contraseña incorrectos.')).toBeVisible();
  expect(state.enabled).toBe(false);
  await panel.getByLabel('Código para configurar 2FA').fill('123456');
  await panel.getByRole('button', { name: 'Confirmar activación' }).click();
  await expect(panel.getByText('Activado', { exact: true })).toBeVisible();
  await expect(panel.getByAltText('QR para configurar la aplicación autenticadora')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Desactivar segundo factor', exact: true }).click();
  await panel.getByLabel('Contraseña actual para desactivar 2FA').fill('CurrentPassword!');
  await panel.getByLabel('Código para configurar 2FA').fill('123456');
  await panel.getByRole('button', { name: 'Confirmar desactivación' }).click();
  await expect(panel.getByText('Desactivado', { exact: true })).toBeVisible();
  expect(state.enabled).toBe(false);
});

test('cancelar configuración oculta QR y no activa 2FA', async ({ page }) => {
  await session(page, 'GENERAL_ADMIN'); const state = await api(page); await page.goto('/dashboard/general-admin/profile');
  await page.getByRole('button', { name: 'Configurar segundo factor' }).click();
  await page.getByRole('button', { name: 'Cancelar configuración' }).click();
  await expect(page.getByAltText('QR para configurar la aplicación autenticadora')).toHaveCount(0);
  expect(state.enabled).toBe(false);
});

test('detalle con reseñas y favoritos conserva anchura móvil', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await session(page); await api(page); await page.goto(`/parqueos/${id}`);
  await expect(page.getByLabel('Tu reseña', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.screenshot({ path: testInfo.outputPath('detail-extras-mobile.png'), fullPage: true });
});
