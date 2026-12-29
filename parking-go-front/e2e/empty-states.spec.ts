import { test, expect, type Page } from '@playwright/test';
test.use({ channel: 'chrome' });
async function setup(
  page: Page,
  failedPath: string,
  options: { role?: string; slow?: boolean; malformed?: boolean } = {},
) {
  await page.addInitScript((role) => {
    const user = {
      id: 'empty-user',
      role,
      firstName: 'Usuario',
      lastName: 'Prueba',
      email: 'empty@example.test',
      status: 'ACTIVE',
      isVerified: true,
    };
    localStorage.setItem('parkingo_token', 'fixture');
    localStorage.setItem(
      'auth-storage',
      JSON.stringify({
        state: { user, token: 'fixture', isAuthenticated: true },
        version: 0,
      }),
    );
  }, options.role ?? 'DRIVER');
  let failed = true;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('http://localhost:3001/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === failedPath && failed) {
      if (options.slow) await gate;
      return options.malformed
        ? route.fulfill({ json: { unexpected: true } })
        : route.fulfill({ status: 503, json: { message: 'Offline' } });
    }
    if (path === '/api/usuarios')
      return route.fulfill({ json: { data: { users: [] } } });
    if (path === '/api/roles')
      return route.fulfill({ json: { data: { roles: [] } } });
    if (path === '/api/tenants')
      return route.fulfill({
        json: {
          data: [
            {
              id: 'tenant',
              nombre: 'Empresa Prueba',
              nit: '123',
              estado: 'ACTIVO',
              usuarioId: 'empty-user',
            },
          ],
        },
      });
    if (path === '/api/estacionamientos/me')
      return route.fulfill({ json: null });
    return route.fulfill({ json: [] });
  });
  return {
    recover() {
      failed = false;
      release();
    },
    release,
  };
}
for (const [label, nav, path, empty] of [
  [
    'tu ticket activo',
    'Ticket & Reserva Activa',
    '/api/reservas/mis-reservas',
    'No tienes ningún ticket activo',
  ],
  [
    'tus vehículos',
    'Mis Vehículos',
    '/api/vehiculos/mis-vehiculos',
    'No tienes vehículos registrados',
  ],
  [
    'tu historial de reservas',
    'Historial de Reservas',
    '/api/reservas/mis-reservas',
    'Todavía no tienes reservas registradas.',
  ],
  [
    'tus calificaciones',
    'Calificar Servicio',
    '/api/calificaciones/mis-resenas',
    'Aún no has calificado ningún parqueo',
  ],
] as const)
  test(`${nav}: un error no es un vacío y reintentar recupera la vista`, async ({
    page,
  }) => {
    const s = await setup(page, path);
    await page.goto('/dashboard');
    await page.getByTitle(nav, { exact: true }).click();
    const retry = page.getByRole('button', {
      name: `Reintentar ${label}`,
      exact: true,
    });
    await expect(retry).toBeVisible({ timeout: 12000 });
    await expect(page.getByText(empty, { exact: false })).toHaveCount(0);
    s.recover();
    await retry.click();
    await expect(page.getByText(empty, { exact: false })).toBeVisible();
  });
test('catálogo fallido no muestra un mapa vacío como resultado correcto', async ({
  page,
}) => {
  const s = await setup(page, '/api/estacionamientos/catalogo');
  await page.goto('/dashboard');
  await expect(
    page.getByText('Se define al reservar', { exact: true }),
  ).toBeVisible();
  await page.getByText('Se define al reservar', { exact: true }).click();
  await expect(
    page.getByText(
      'Elige un parqueo y abre su reserva para definir la fecha, la modalidad y la duración.',
      { exact: true },
    ),
  ).toBeVisible();
  const retry = page.getByRole('button', {
    name: 'Reintentar los parqueos',
    exact: true,
  });
  await expect(retry).toBeVisible();
  await expect(
    page.getByText('No se encontraron parqueos con estos filtros', {
      exact: false,
    }),
  ).toHaveCount(0);
  s.recover();
  await retry.click();
  await expect(
    page.getByText('No se encontraron parqueos con estos filtros', {
      exact: false,
    }),
  ).toBeVisible();
});
test('carga de vehículos no afirma que no existen y respuesta inválida permite reintentar', async ({
  page,
}) => {
  const s = await setup(page, '/api/vehiculos/mis-vehiculos', {
    slow: true,
    malformed: true,
  });
  await page.goto('/dashboard');
  await expect(
    page.getByRole('option', { name: 'Consultando vehículos…', exact: true }),
  ).toHaveCount(1);
  await page.getByTitle('Mis Vehículos', { exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Cargando tus vehículos' }),
  ).toBeVisible();
  await expect(
    page.getByText('No tienes vehículos registrados', { exact: true }),
  ).toHaveCount(0);
  s.release();
  await expect(
    page.getByRole('button', { name: 'Reintentar tus vehículos', exact: true }),
  ).toBeVisible();
  s.recover();
  await page
    .getByRole('button', { name: 'Reintentar tus vehículos', exact: true })
    .click();
  await expect(
    page.getByText('No tienes vehículos registrados', { exact: true }),
  ).toBeVisible();
});
for (const role of ['SUPER_ADMIN', 'PARKING_ADMIN'])
  test(`${role}: listado fallido permite reintentar sin afirmar que no hay usuarios`, async ({
    page,
  }) => {
    const path = '/api/usuarios';
    const s = await setup(page, path, { role });
    await page.goto(
      role === 'SUPER_ADMIN'
        ? '/dashboard/admin/users'
        : '/dashboard/parking-admin/users',
    );
    await expect(
      page.getByRole('button', { name: 'Reintentar lista', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('No se encontraron usuarios', { exact: true }),
    ).toHaveCount(0);
    s.recover();
    await page
      .getByRole('button', { name: 'Reintentar lista', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: 'Reintentar lista', exact: true }),
    ).toHaveCount(0);
  });

for (const path of ['/api/tenants', '/api/tenants/tenant/horarios'])
  test(`horarios: ${path} fallido no ofrece guardar valores de propuesta`, async ({
    page,
  }) => {
    const s = await setup(page, path, { role: 'PARKING_ADMIN' });
    await page.goto('/dashboard/parking-admin/estacionamiento');
    await page.getByRole('button', { name: /Horarios de Atención/ }).click();
    const retry = page.getByRole('button', {
      name:
        path === '/api/tenants'
          ? 'Reintentar las empresas para configurar horarios'
          : 'Reintentar los horarios guardados',
      exact: true,
    });
    await expect(retry).toBeVisible({ timeout: 12000 });
    await expect(
      page.getByRole('button', { name: /Guardar Horarios de la Empresa/ }),
    ).toHaveCount(0);
    s.recover();
    await retry.click();
    await expect(
      page.getByRole('button', { name: /Guardar Horarios de la Empresa/ }),
    ).toBeVisible();
    await expect(
      page.getByText(/los valores iniciales son una propuesta/),
    ).toBeVisible();
  });
