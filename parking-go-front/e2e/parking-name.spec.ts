import { test, expect, type Page } from "@playwright/test";
test.use({ channel: "chrome" });
const id = "11111111-2222-4333-8444-555555555555";
async function setup(page: Page, role = "PARKING_ADMIN") {
  await page.addInitScript(
    ({ role }) => {
      const user = {
        id: "owner",
        role,
        firstName: "Usuario",
        lastName: "Prueba",
        email: "owner@example.test",
        status: "ACTIVE",
        isVerified: true,
      };
      localStorage.setItem("parkingo_token", "fixture");
      localStorage.setItem(
        "auth-storage",
        JSON.stringify({
          state: { user, token: "fixture", isAuthenticated: true },
          version: 0,
        }),
      );
    },
    { role },
  );
  let row = {
    id,
    nombre: "Parqueo Original",
    direccion: "Avenida Prueba",
    latitud: -17.39,
    longitud: -66.15,
    estado: "PENDIENTE",
    tenantId: "tenant",
    tenant: { id: "tenant", nombre: "Empresa", nit: "123", usuarioId: "owner" },
    fotos: [],
    horarios: [],
    motivoRechazo: null,
    fechaAprobacion: null,
    createdAt: "2026-12-01T12:00:00Z",
    updatedAt: "2026-12-01T12:00:00Z",
  };
  const requests: { nombre: string }[] = [];
  await page.route("http://localhost:3001/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (
      path === `/api/estacionamientos/${id}/nombre` &&
      req.method() === "PUT"
    ) {
      const body = req.postDataJSON() as { nombre: string };
      requests.push(body);
      if (body.nombre.toLowerCase() === "central")
        return route.fulfill({
          status: 409,
          json: {
            message:
              "Ya existe un parqueo con ese nombre o uno equivalente. Elige otro nombre para distinguirlo.",
          },
        });
      row = { ...row, nombre: body.nombre };
      return route.fulfill({ json: row });
    }
    if (path === "/api/estacionamientos/me")
      return route.fulfill({ json: row });
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard/parking-admin/estacionamiento");
  await page.getByRole("button", { name: /Ver Ficha Técnica/ }).click();
  return requests;
}
for (const role of ["PARKING_ADMIN", "HOST"])
  test(`${role}: rechaza coincidencia, conserva nombre y permite corregir`, async ({
    page,
  }) => {
    const requests = await setup(page, role);
    await page
      .getByRole("button", { name: "Editar nombre", exact: true })
      .click();
    const form = page.getByRole("form", { name: "Editar nombre del parqueo" });
    const input = form.getByLabel("Nombre del parqueo");
    await input.fill("Central");
    await form.getByRole("button", { name: "Guardar nombre" }).click();
    await expect(form.getByRole("alert")).toContainText("Ya existe");
    await expect(input).toHaveValue("Central");
    await expect(
      page.getByRole("heading", { name: "Parqueo Original", exact: true }),
    ).toBeVisible();
    await input.fill("  Nuevo   Parqueo ");
    await form.getByRole("button", { name: "Guardar nombre" }).click();
    await expect(form).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Nuevo Parqueo", exact: true }),
    ).toBeVisible();
    expect(requests).toEqual([
      { nombre: "Central" },
      { nombre: "Nuevo Parqueo" },
    ]);
  });
test("cancelar o un nombre vacío no envía cambios y mantiene la ficha", async ({
  page,
}) => {
  const requests = await setup(page);
  await page
    .getByRole("button", { name: "Editar nombre", exact: true })
    .click();
  const form = page.getByRole("form", { name: "Editar nombre del parqueo" });
  await form.getByLabel("Nombre del parqueo").fill("   ");
  await form.getByRole("button", { name: "Guardar nombre" }).click();
  await expect(form.getByRole("alert")).toContainText("al menos 3");
  expect(requests).toHaveLength(0);
  await form.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page
    .getByRole("button", { name: "Editar nombre", exact: true })
    .click();
  await expect(form.getByLabel("Nombre del parqueo")).toHaveValue(
    "Parqueo Original",
  );
  expect(requests).toHaveLength(0);
});
test("editor de nombre se adapta a móvil", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page
    .getByRole("button", { name: "Editar nombre", exact: true })
    .click();
  await expect(
    page.getByRole("form", { name: "Editar nombre del parqueo" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("editar-nombre-movil.png"),
    fullPage: true,
  });
});
