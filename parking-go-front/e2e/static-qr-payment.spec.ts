import { test, expect, type Page } from "@playwright/test";
test.use({ channel: "chrome" });
const parkingId = "11111111-2222-4333-8444-555555555555";
const spaceId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const user = {
  id: "driver-test",
  role: "DRIVER",
  firstName: "Conductor",
  lastName: "Prueba",
  email: "conductor@example.com",
  isVerified: true,
  status: "ACTIVE",
};
const pixel =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK9sAAAAASUVORK5CYII=";
async function session(page: Page, role = "DRIVER") {
  await page.addInitScript(
    ({ user, role }) => {
      localStorage.setItem("parkingo_token", "test-token");
      localStorage.setItem(
        "auth-storage",
        JSON.stringify({
          state: {
            user: {
              ...user,
              role,
              id: role === "DRIVER" ? "driver-test" : "operator-test",
            },
            token: "test-token",
            isAuthenticated: true,
          },
          version: 0,
        }),
      );
    },
    { user, role },
  );
}
async function api(
  page: Page,
  options: {
    missing?: boolean;
    expired?: boolean;
    broken?: boolean;
    conflict?: boolean;
    created?: boolean;
  } = {},
) {
  let estado = "PENDIENTE_PAGO";
  let created = options.created ?? true;
  let confirms = 0;
  let starts = 0;
  const bodies: Array<Record<string, unknown>> = [];
  const boleta = () => ({
    id: "qr-reservation",
    codigoReserva: "TKT-QR-TEST",
    estado,
    total: 10,
    modalidad: "HORA",
    metodoPago: "QR",
    qrToken:
      estado === "CONFIRMADA"
        ? "PARKINGO:ACCESS:CONFIRMED"
        : "PARKINGO:PROTECTED_PENDING_PAYMENT:TKT-QR-TEST",
    estacionamientoId: parkingId,
    estacionamientoNombre: "Parqueo QR de prueba",
    estacionamientoDireccion: "Avenida Demo",
    clienteId: "driver-test",
    clienteNombre: "Conductor Prueba",
    clienteEmail: "conductor@example.com",
    fechaCreacion: new Date().toISOString(),
    pagos: [],
    detalles: [
      {
        id: "detail-test",
        espacioId: spaceId,
        codigoEspacio: "A-1",
        tipoEspacio: "AUTO",
        vehiculoPlaca: "DEMO123",
        vehiculoModelo: "Vehículo Demo",
        inicioReserva: new Date().toISOString(),
        finReserva: new Date(Date.now() + 3600000).toISOString(),
        precioUnitarioAplicado: 10,
        subtotal: 10,
        serviciosExtras: [],
        movimientos: [],
      },
    ],
  });
  await page.route("http://localhost:3001/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path === "/uploads/payment_qr/test.jpeg")
      return options.broken
        ? route.fulfill({ status: 404 })
        : route.fulfill({
            contentType: "image/png",
            body: Buffer.from(pixel, "base64"),
          });
    if (path === "/api/reservas/qr-reservation/iniciar-pago") {
      starts++;
      if (options.missing || options.expired)
        return route.fulfill({
          status: options.expired ? 400 : 503,
          json: {
            message: options.expired
              ? "El QR bancario del parqueo venció."
              : "Este parqueo todavía no tiene un QR bancario configurado.",
          },
        });
      return route.fulfill({
        json: {
          metodoPago: "QR",
          requiereAccionCliente: true,
          confirmacionManual: true,
          qrData: {
            imagenUrl: "/uploads/payment_qr/test.jpeg",
            banco: "Banco Prueba",
            titular: "Titular Prueba",
            validoHasta: "2099-12-21T04:00:00Z",
            expiraEn: new Date(Date.now() + 600000).toISOString(),
          },
          instrucciones: "El operador debe comprobar el abono.",
        },
      });
    }
    if (path === "/api/reservas/qr-reservation/confirmar-pago") {
      confirms++;
      bodies.push(req.postDataJSON() as Record<string, unknown>);
      if (options.conflict)
        return route.fulfill({
          status: 400,
          json: {
            message: "La reserva venció. No es posible confirmar el pago.",
          },
        });
      estado = "CONFIRMADA";
      return route.fulfill({ json: boleta() });
    }
    if (path === "/api/reservas/qr-reservation")
      return route.fulfill({ json: boleta() });
    if (path === "/api/reservas/mis-reservas")
      return route.fulfill({ json: created ? [boleta()] : [] });
    if (path === "/api/reservas/estacionamiento/" + parkingId)
      return route.fulfill({ json: [boleta()] });
    if (path === "/api/estacionamientos/operador/asignado")
      return route.fulfill({
        json: {
          id: parkingId,
          nombre: "Parqueo QR de prueba",
          direccion: "Avenida Demo",
        },
      });
    if (path === "/api/estacionamientos/catalogo")
      return route.fulfill({
        json: [
          {
            id: parkingId,
            nombre: "Parqueo QR de prueba",
            direccion: "Avenida Demo",
            latitud: -17.78,
            longitud: -63.18,
            espaciosDisponibles: 1,
            totalEspacios: 1,
            precioHora: 5,
            fotos: [],
            horarios: [],
            tarifas: [{ modalidad: "HORA", monto: 5 }],
            serviciosExtras: [],
            espacios: [
              {
                id: spaceId,
                codigoEspacio: "A-1",
                tipo: "AUTO",
                nivel: "PB",
                estado: "DISPONIBLE",
              },
            ],
          },
        ],
      });
    if (path === "/api/vehiculos/mis-vehiculos")
      return route.fulfill({
        json: [
          {
            id: "vehicle-test",
            placa: "DEMO123",
            modelo: "Vehículo Demo",
            color: "Gris",
            tipo: "SEDAN",
            esPredeterminado: true,
          },
        ],
      });
    if (path === "/api/reservas/cotizar")
      return route.fulfill({
        json: {
          estacionamientoNombre: "Parqueo QR de prueba",
          detallesEspacios: [],
          totalGeneral: 10,
        },
      });
    if (path === "/api/reservas" && req.method() === "POST") {
      created = true;
      bodies.push(req.postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: boleta() });
    }
    return route.fulfill({ json: [] });
  });
  return {
    get confirms() {
      return confirms;
    },
    get starts() {
      return starts;
    },
    get estado() {
      return estado;
    },
    bodies,
    confirmExternally: () => {
      estado = "CONFIRMADA";
    },
    cancel: () => {
      estado = "CANCELADA";
    },
  };
}
async function openQr(page: Page) {
  await page.goto("/dashboard");
  await page.getByTitle("Ticket & Reserva Activa", { exact: true }).click();
  await page.getByRole("button", { name: /Ver QR bancario/ }).click();
  return page.getByRole("dialog", { name: "Pago con QR bancario" });
}
test("conductor ve la imagen bancaria original y nunca confirma su propio pago", async ({
  page,
}) => {
  await session(page);
  const state = await api(page);
  const dialog = await openQr(page);
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toHaveAttribute(
    "src",
    "http://localhost:3001/uploads/payment_qr/test.jpeg",
  );
  await expect(dialog.getByText("Destinatario: Titular Prueba")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Confirmar pago|Ya pagué/ }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Volver a mi reserva" }).click();
  expect(state.confirms).toBe(0);
  expect(state.estado).toBe("PENDIENTE_PAGO");
});
test("reabrir el pago vuelve a consultar el QR sin generar una acreditación", async ({
  page,
}) => {
  await session(page);
  const state = await api(page);
  let dialog = await openQr(page);
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Volver a mi reserva" }).click();
  await page.getByRole("button", { name: /Ver QR bancario/ }).click();
  dialog = page.getByRole("dialog", { name: "Pago con QR bancario" });
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toBeVisible();
  expect(state.starts).toBeGreaterThan(1);
  expect(state.confirms).toBe(0);
});
test("operador debe marcar que verificó el abono antes de confirmar", async ({
  page,
}) => {
  await session(page, "PARKING_OPERATOR");
  const state = await api(page);
  await page.goto("/dashboard/operator/reservas");
  await page.getByRole("button", { name: "Revisar transferencia QR" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Confirmar transferencia QR",
  });
  await expect(
    dialog.getByRole("button", { name: "Confirmar pago QR verificado" }),
  ).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await dialog
    .getByRole("button", { name: "Confirmar pago QR verificado" })
    .click();
  await expect(
    page.getByRole("article", { name: "TKT-QR-TEST" }),
  ).toContainText("CONFIRMADA");
  expect(state.bodies[0]).toMatchObject({
    metodoPago: "QR",
    confirmadoManualmente: true,
  });
  expect(state.confirms).toBe(1);
  await expect(page.locator("#toast-container .toast-success")).toContainText("Pago QR confirmado y registrado correctamente.");
});
test("cancelar revisión manual no modifica la reserva", async ({ page }) => {
  await session(page, "PARKING_OPERATOR");
  const state = await api(page);
  await page.goto("/dashboard/operator/reservas");
  await page.getByRole("button", { name: "Revisar transferencia QR" }).click();
  await page.getByRole("button", { name: "Cancelar revisión" }).click();
  expect(state.confirms).toBe(0);
});
test("confirmación rechazada por vencimiento no informa pago exitoso", async ({
  page,
}) => {
  await session(page, "PARKING_OPERATOR");
  const state = await api(page, { conflict: true });
  await page.goto("/dashboard/operator/reservas");
  await page.getByRole("button", { name: "Revisar transferencia QR" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Confirmar transferencia QR",
  });
  await dialog.getByRole("checkbox").check();
  await dialog
    .getByRole("button", { name: "Confirmar pago QR verificado" })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("La reserva venció");
  expect(state.estado).toBe("PENDIENTE_PAGO");
});
for (const options of [{ missing: true }, { expired: true }])
  test(`QR no configurado o vencido no muestra un código inventado: ${JSON.stringify(options)}`, async ({
    page,
  }) => {
    await session(page);
    const state = await api(page, options);
    const dialog = await openQr(page);
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(
      dialog.getByAltText("QR bancario estático del parqueo"),
    ).toHaveCount(0);
    expect(state.confirms).toBe(0);
  });
test("conductor recibe por consulta el pago confirmado por el operador", async ({
  page,
}) => {
  await session(page);
  const state = await api(page);
  const dialog = await openQr(page);
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toBeVisible();
  state.confirmExternally();
  await dialog
    .getByRole("button", { name: "Consultar confirmación del operador" })
    .click();
  await expect(
    dialog.getByText(/El personal del parqueo confirmó tu pago/),
  ).toBeVisible();
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toHaveCount(0);
  expect(state.confirms).toBe(0);
});
test("reserva cancelada mientras se muestra el QR impide seguir transfiriendo", async ({
  page,
}) => {
  await session(page);
  const state = await api(page);
  const dialog = await openQr(page);
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toBeVisible();
  state.cancel();
  await dialog
    .getByRole("button", { name: "Consultar confirmación del operador" })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("cancelada o vencida");
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toHaveCount(0);
});
test("emitir una reserva QR conserva el método elegido en el backend", async ({
  page,
}) => {
  await session(page);
  const state = await api(page, { created: false });
  await page.goto(`/dashboard?reservar=${parkingId}`);
  const booking = page.getByRole("dialog", { name: "Reservar parqueo" });
  await booking.getByText("QR bancario estático", { exact: true }).click();
  await booking
    .getByRole("button", { name: /Emitir Boleta y Reservar/ })
    .click();
  await expect(
    page
      .getByRole("dialog", { name: "Pago con QR bancario" })
      .getByAltText("QR bancario estático del parqueo"),
  ).toBeVisible();
  expect(state.bodies[0]).toMatchObject({
    metodoPago: "QR",
    estacionamientoId: parkingId,
  });
  expect(state.confirms).toBe(0);
});
test("QR en móvil permite abrir la imagen original sin desbordar la pantalla", async ({
  page,
}, testInfo) => {
  await session(page);
  await api(page);
  const dialog = await openQr(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    dialog.getByAltText("QR bancario estático del parqueo"),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Abrir imagen bancaria original" }),
  ).toHaveAttribute(
    "href",
    "http://localhost:3001/uploads/payment_qr/test.jpeg",
  );
  expect(await dialog.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
    390,
  );
  await page.screenshot({
    path: testInfo.outputPath("static-qr-mobile.png"),
    fullPage: true,
  });
});
