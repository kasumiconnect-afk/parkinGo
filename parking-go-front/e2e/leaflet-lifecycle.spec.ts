import { test, expect, type Page } from "@playwright/test";
test.use({ channel: "chrome" });
const id = "11111111-2222-4333-8444-555555555555";
const parking = {
  id,
  nombre: "Parqueo mapa de prueba",
  direccion: "Avenida Prueba",
  latitud: -17.78,
  longitud: -63.18,
  espaciosDisponibles: 3,
  totalEspacios: 3,
  precioHora: 5,
  fotos: [],
  horarios: [],
  tarifas: [{ modalidad: "HORA", monto: 5 }],
  serviciosExtras: [],
  espacios: [],
};
async function setup(page: Page, role = "DRIVER") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((role) => {
    const user = {
      id: "map-owner",
      role,
      firstName: "Usuario",
      lastName: "Prueba",
      email: "map@example.test",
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
  }, role);
  await page.route("https://*.tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
        "base64",
      ),
    }),
  );
  await page.route("http://localhost:3001/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      path === "/api/estacionamientos/catalogo" ||
      path === "/api/public/estacionamientos"
    )
      return route.fulfill({ json: [parking] });
    if (path === "/api/estacionamientos/me")
      return route.fulfill({
        json: {
          ...parking,
          tenantId: "tenant",
          tenant: {
            id: "tenant",
            nombre: "Empresa",
            nit: "123",
            usuarioId: "map-owner",
          },
          estado: "PENDIENTE",
          motivoRechazo: null,
          fechaAprobacion: null,
          createdAt: "2026-12-01T12:00:00Z",
          updatedAt: "2026-12-01T12:00:00Z",
        },
      });
    return route.fulfill({ json: [] });
  });
  return errors;
}
async function zoomAndLeave(
  page: Page,
  mapSelector: string,
  leaveSelector: string,
) {
  await expect(
    page.locator(mapSelector).locator(".leaflet-control-zoom-in"),
  ).toBeVisible();
  // Start a real zoom, give Leaflet its animation frames, then leave before its 250ms fallback timer.
  await page.evaluate(
    ({ mapSelector, leaveSelector }) =>
      new Promise<void>((resolve) => {
        const zoom = document.querySelector<HTMLElement>(
            `${mapSelector} .leaflet-control-zoom-in`,
          ),
          leave = document.querySelector<HTMLElement>(leaveSelector);
        if (!zoom || !leave) throw Error("Faltan controles del mapa");
        zoom.click();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            leave.click();
            resolve();
          }),
        );
      }),
    { mapSelector, leaveSelector },
  );
  await expect(page.locator(mapSelector)).toHaveCount(0);
  // This bound deliberately outlives Leaflet's pending 250ms transition callback.
  await page.waitForTimeout(400);
}
test("conductor: zoom seguido de cambio de vista no deja callbacks sobre un mapa eliminado", async ({
  page,
}) => {
  const errors = await setup(page);
  await page.goto("/dashboard");
  for (let i = 0; i < 3; i++) {
    await zoomAndLeave(
      page,
      ".leaflet-container",
      'a[title="Ticket & Reserva Activa"]',
    );
    expect(errors).toEqual([]);
    await page.getByTitle("Buscar Parqueos", { exact: true }).click();
  }
  await expect(page.locator(".leaflet-container")).toBeVisible();
});
test("ficha del propietario: zoom y volver al listado permite volver a abrir el mapa", async ({
  page,
}) => {
  const errors = await setup(page, "PARKING_ADMIN");
  await page.goto("/dashboard/parking-admin/estacionamiento");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: /Ver Ficha Técnica/ }).click();
    await zoomAndLeave(
      page,
      ".leaflet-container",
      'button[title="Volver al listado general"]',
    );
    expect(errors).toEqual([]);
  }
  await page.getByRole("button", { name: /Ver Ficha Técnica/ }).click();
  await expect(page.locator(".leaflet-container")).toBeVisible();
});
test("mapa público: controles de zoom funcionan y abrir la ficha durante zoom no genera errores", async ({
  page,
}) => {
  const errors = await setup(page);
  await page.goto("/");
  const map = page.locator("#mapa-envivo .leaflet-container");
  await expect(map).toBeVisible();
  const tiles = map.locator(".leaflet-tile");
  await expect(tiles.first()).toHaveAttribute("src", /tile.openstreetmap/);
  const before = await tiles.first().getAttribute("src");
  await map.locator(".leaflet-control-zoom-in").click();
  await expect.poll(() => tiles.first().getAttribute("src")).not.toBe(before);
  await map.locator(".public-map-marker").click();
  await zoomAndLeave(
    page,
    "#mapa-envivo .leaflet-container",
    `#mapa-envivo a[href="/parqueos/${id}"]`,
  );
  expect(errors).toEqual([]);
});

test("conductor: seleccionar un marcador y salir durante flyTo no deja animaciones activas", async ({
  page,
}) => {
  const errors = await setup(page);
  await page.goto("/dashboard");
  await expect(page.locator(".driver-map-pin-badge")).toBeVisible();
  await page.locator(".driver-map-pin-badge").click();
  await expect(page.locator(".driver-map-pin-badge.is-selected")).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            document
              .querySelector<HTMLElement>('a[title="Ticket & Reserva Activa"]')!
              .click();
            resolve();
          }),
        ),
      ),
  );
  await expect(page.locator(".leaflet-container")).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(errors).toEqual([]);
  await page.getByTitle("Buscar Parqueos", { exact: true }).click();
  await expect(page.locator(".leaflet-container")).toBeVisible();
});
