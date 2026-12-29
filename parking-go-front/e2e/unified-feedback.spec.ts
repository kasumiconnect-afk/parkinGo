import { test, expect, type Page } from "@playwright/test";
test.use({ channel: "chrome" });
async function session(page: Page, role = "SUPER_ADMIN") {
  await page.addInitScript((role) => {
    const user = {
      id: "feedback-user",
      role,
      firstName: "Original",
      lastName: "Prueba",
      email: "feedback@example.com",
      ci: "TEST",
      status: "ACTIVE",
      isVerified: true,
    };
    localStorage.setItem("parkingo_token", "feedback-session");
    localStorage.setItem(
      "auth-storage",
      JSON.stringify({
        state: { user, token: "feedback-session", isAuthenticated: true },
        version: 0,
      }),
    );
  }, role);
}
async function emptyApi(page: Page) {
  await page.route("http://localhost:3001/api/**", (route) =>
    route.fulfill({ json: [] }),
  );
}
for (const [role, url] of [
  ["SUPER_ADMIN", "/dashboard/admin/profile"],
  ["GENERAL_ADMIN", "/dashboard/general-admin/profile"],
  ["PARKING_ADMIN", "/dashboard/parking-admin/profile"],
  ["PARKING_OPERATOR", "/dashboard/operator/profile"],
  ["DRIVER", "/dashboard"],
]) {
  test(`${role}: error de perfil conserva formulario y sesión; reintento confirma guardado`, async ({
    page,
  }) => {
    await session(page, role);
    let fail = true,
      requests = 0;
    let release: () => void = () => {};
    await page.route("http://localhost:3001/api/**", async (route) => {
      const p = new URL(route.request().url()).pathname;
      if (
        p === "/api/usuarios/feedback-user" &&
        route.request().method() === "PATCH"
      ) {
        requests++;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return route.fulfill(
          fail
            ? { status: 500, json: { message: "Internal failure" } }
            : { json: { data: { user: { firstName: "Nuevo" } } } },
        );
      }
      if (p === "/api/auth/2fa/status")
        return route.fulfill({ json: { data: { enabled: false } } });
      return route.fulfill({ json: [] });
    });
    await page.goto(url);
    if (role === "DRIVER")
      await page.getByTitle("Mi Perfil", { exact: true }).click();
    const name = page.locator("input.profile-input").first();
    await expect(name).toHaveValue("Original");
    await name.fill("Nuevo");
    const save = page.getByRole("button", { name: "Guardar Información" });
    await save.click();
    await expect.poll(() => requests).toBe(1);
    await expect(
      page.getByRole("button", { name: "Guardando Cambios..." }),
    ).toBeDisabled();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("auth-storage")!).state.user
            .firstName,
      ),
    ).toBe("Original");
    await expect(page.locator("#toast-container .toast-success")).toHaveCount(
      0,
    );
    release();
    await expect(page.locator("#toast-container .toast-error")).toContainText(
      "No se pudo guardar el perfil",
    );
    await expect(name).toHaveValue("Nuevo");
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("auth-storage")!).state.user
            .firstName,
      ),
    ).toBe("Original");
    fail = false;
    await save.click();
    await expect.poll(() => requests).toBe(2);
    release();
    await expect(page.locator("#toast-container .toast-success")).toContainText(
      "Perfil guardado correctamente",
    );
    await expect(page.locator("#toast-container .toast-error")).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("auth-storage")!).state.user
            .firstName,
      ),
    ).toBe("Nuevo");
  });
}
test("avisos distinguen éxito y error, deduplican y no interpretan HTML", async ({
  page,
}) => {
  await emptyApi(page);
  await page.goto("/");
  await page.evaluate(async () => {
    const path = "/src/core/utils/toastr.ts";
    const { showToast } = await import(path);
    showToast.success("Guardado de prueba");
    showToast.error("<img src=x onerror=alert(1)>");
    showToast.error("<img src=x onerror=alert(1)>");
  });
  await expect(page.locator("#toast-container .toast-success")).toHaveAttribute(
    "role",
    "status",
  );
  await expect(page.locator("#toast-container .toast-error")).toHaveAttribute(
    "role",
    "alert",
  );
  await expect(page.locator("#toast-container .toast-error")).toHaveCount(1);
  await expect(page.locator("#toast-container img")).toHaveCount(0);
  await page
    .locator("#toast-container .toast-error")
    .getByRole("button", { name: "Cerrar" })
    .click();
  await expect(page.locator("#toast-container .toast-error")).toHaveCount(0);
});
test("confirmación común permite volver, escapar y confirmar sin diálogo del navegador", async ({
  page,
}, info) => {
  await emptyApi(page);
  await page.goto("/");
  let native = 0;
  page.on("dialog", () => native++);
  async function open() {
    return page.evaluate(async () => {
      const path = "/src/core/utils/confirmAction.ts";
      return (await import(path)).confirmAction({
        title: "Eliminar fotografía",
        message: "¿Deseas eliminar esta fotografía?",
        confirmLabel: "Eliminar",
      });
    });
  }
  const cancel = open();
  const dialog = page.getByRole("alertdialog", { name: "Eliminar fotografía" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Volver" })).toBeFocused();
  await dialog.getByRole("button", { name: "Volver" }).click();
  expect(await cancel).toBe(false);
  const escape = open();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await escape).toBe(false);
  const accept = open();
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: info.outputPath("confirmacion-comun.png") });
  await dialog.getByRole("button", { name: "Eliminar", exact: true }).click();
  expect(await accept).toBe(true);
  expect(native).toBe(0);
});
test("confirmación común en móvil no desborda y cancela por defecto", async ({
  page,
}, info) => {
  await emptyApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const result = page.evaluate(async () => {
    const path = "/src/core/utils/confirmAction.ts";
    return (await import(path)).confirmAction(
      "¿Deseas eliminar permanentemente este elemento?",
    );
  });
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((e) => e.getBoundingClientRect().width),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("confirmacion-movil.png") });
  await dialog.getByRole("button", { name: "Volver" }).click();
  expect(await result).toBe(false);
});
test("confirmaciones simultáneas no duplican una acción", async ({ page }) => {
  await emptyApi(page);
  await page.goto("/");
  const first = page.evaluate(async () => {
    const path = "/src/core/utils/confirmAction.ts";
    return (await import(path)).confirmAction("¿Eliminar elemento?");
  });
  await expect(page.getByRole("alertdialog")).toBeVisible();
  const second = await page.evaluate(async () => {
    const path = "/src/core/utils/confirmAction.ts";
    return (await import(path)).confirmAction("¿Eliminar elemento?");
  });
  expect(second).toBe(false);
  await expect(page.getByRole("alertdialog")).toHaveCount(1);
  await page.getByRole("button", { name: "Volver", exact: true }).click();
  expect(await first).toBe(false);
});
test("eliminar vehículo requiere confirmación y volver no envía solicitudes", async ({
  page,
}) => {
  await session(page, "DRIVER");
  let deletes = 0;
  let vehicles = [
    {
      id: "vehicle",
      placa: "TEST123",
      modelo: "Demo",
      marca: "Marca",
      color: "Gris",
      tipo: "SEDAN",
      esPredeterminado: true,
    },
  ];
  await page.route("http://localhost:3001/api/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === "/api/vehiculos/mis-vehiculos")
      return route.fulfill({ json: vehicles });
    if (
      p === "/api/vehiculos/vehicle" &&
      route.request().method() === "DELETE"
    ) {
      deletes++;
      vehicles = [];
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  await page.getByRole("link", { name: /Mis Vehículos/ }).click();
  await page.getByTitle("Eliminar vehículo", { exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  expect(deletes).toBe(0);
  await dialog.getByRole("button", { name: "Volver" }).click();
  expect(deletes).toBe(0);
  await expect(page.getByText("TEST123", { exact: true })).toBeVisible();
  await page.getByTitle("Eliminar vehículo", { exact: true }).click();
  await dialog.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect.poll(() => deletes).toBe(1);
  await expect(page.locator("#toast-container .toast-success")).toContainText(
    "Vehículo eliminado",
  );
});
test("cancelar reserva muestra cancelación y permite reintentar sin perder el ticket", async ({
  page,
}) => {
  await session(page, "DRIVER");
  let fail = true,
    calls = 0,
    estado = "PENDIENTE_PAGO";
  const booking = () => ({
    id: "booking",
    codigoReserva: "TKT-FEEDBACK",
    estado,
    total: 10,
    modalidad: "HORA",
    metodoPago: "EFECTIVO",
    qrToken: "PARKINGO:TEST",
    estacionamientoId: "11111111-2222-4333-8444-555555555555",
    estacionamientoNombre: "Parqueo de prueba",
    estacionamientoDireccion: "Demo",
    clienteId: "feedback-user",
    clienteNombre: "Original Prueba",
    fechaCreacion: new Date().toISOString(),
    pagos: [],
    detalles: [
      {
        id: "detail",
        espacioId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        codigoEspacio: "A-1",
        tipoEspacio: "AUTO",
        vehiculoPlaca: "TEST123",
        inicioReserva: new Date().toISOString(),
        finReserva: new Date(Date.now() + 3600000).toISOString(),
        precioUnitarioAplicado: 10,
        subtotal: 10,
        serviciosExtras: [],
        movimientos: [],
      },
    ],
  });
  await page.route("http://localhost:3001/api/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === "/api/reservas/mis-reservas")
      return route.fulfill({ json: [booking()] });
    if (p === "/api/reservas/booking/cancelar") {
      calls++;
      if (fail)
        return route.fulfill({
          status: 409,
          json: { message: "No se pudo cancelar la reserva de prueba" },
        });
      estado = "CANCELADA";
      return route.fulfill({ json: booking() });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  await page.getByTitle("Ticket & Reserva Activa", { exact: true }).click();
  await page.getByRole("button", { name: /Cancelar Reserva/ }).click();
  await page.getByRole("button", { name: "Sí, cancelar", exact: true }).click();
  await expect(page.locator("#toast-container .toast-error")).toContainText(
    "No se pudo cancelar",
  );
  await expect(
    page.getByRole("button", { name: "Sí, cancelar", exact: true }),
  ).toBeVisible();
  expect(calls).toBe(1);
  fail = false;
  await page.getByRole("button", { name: "Sí, cancelar", exact: true }).click();
  await expect(page.locator("#toast-container .toast-success")).toContainText(
    "Reserva cancelada correctamente",
  );
  expect(calls).toBe(2);
  await expect(
    page.getByText(/Estadía finalizada\. Comprobante guardado/),
  ).toHaveCount(0);
});
test("errores de red expresan resultado no confirmado y los de negocio conservan detalle útil", async ({
  page,
}) => {
  await emptyApi(page);
  await page.goto("/");
  const results = await page.evaluate(async () => {
    const path = "/src/core/utils/feedbackError.ts";
    const { feedbackError } = await import(path);
    return [
      feedbackError({ isAxiosError: true, message: "Network Error" }),
      feedbackError({
        isAxiosError: true,
        response: {
          status: 409,
          data: {
            message: ["La plaza ya está ocupada.", "Selecciona otra plaza."],
          },
        },
      }),
      feedbackError(
        {
          isAxiosError: true,
          response: { status: 500, data: { message: "SQL private details" } },
        },
        "No se pudo guardar.",
      ),
    ];
  });
  expect(results[0]).toContain("No se pudo confirmar la operación");
  expect(results[1]).toContain("La plaza ya está ocupada");
  expect(results[2]).toBe("No se pudo guardar.");
});
test("reseña fallida conserva comentario y solo lo limpia cuando confirma el servidor", async ({
  page,
}) => {
  await session(page, "DRIVER");
  let fail = true;
  const id = "11111111-2222-4333-8444-555555555555";
  await page.route("http://localhost:3001/api/**", (route) => {
    const url = new URL(route.request().url());
    if (
      url.pathname === "/api/public/estacionamientos" ||
      url.pathname === "/api/estacionamientos/catalogo"
    )
      return route.fulfill({
        json: [
          {
            id,
            nombre: "Parqueo de prueba",
            direccion: "Demo",
            latitud: -17.78,
            longitud: -63.18,
            totalEspacios: 2,
            espaciosDisponibles: 2,
            precioHora: 5,
            tarifas: [{ id: "rate", modalidad: "HORA", monto: 5 }],
            fotos: [],
            horarios: [],
            serviciosExtras: [],
            espacios: [],
          },
        ],
      });
    if (
      url.pathname === "/api/calificaciones" &&
      route.request().method() === "POST"
    )
      return route.fulfill(
        fail
          ? {
              status: 409,
              json: { message: "No se pudo publicar la reseña de prueba" },
            }
          : {
              status: 201,
              json: {
                id: "review",
                estacionamientoId: id,
                puntaje: 5,
                comentario: "Comentario conservado de prueba",
                estacionamientoNombre: "Parqueo de prueba",
                createdAt: new Date().toISOString(),
              },
            },
      );
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  await page.getByRole("link", { name: /Calificar Servicio/ }).click();
  const comment = page.getByPlaceholder(/Escribe tu opinión honesta/);
  await comment.fill("Comentario conservado de prueba");
  await page.getByRole("button", { name: "Publicar Calificación" }).click();
  await expect(page.locator("#toast-container .toast-error")).toContainText(
    "No se pudo publicar",
  );
  await expect(comment).toHaveValue("Comentario conservado de prueba");
  fail = false;
  await page.getByRole("button", { name: "Publicar Calificación" }).click();
  await expect(page.locator("#toast-container .toast-success")).toContainText(
    "Reseña publicada",
  );
  await expect(comment).toHaveValue("");
  await expect(page.locator("#toast-container .toast-error")).toHaveCount(0);
});
test('la ficha de usuario permanece disponible en un diálogo informativo hasta cerrar',async({page})=>{
 await session(page);await page.route('http://localhost:3001/api/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({json:p==='/api/usuarios'?{data:{users:[{id:'target',firstName:'Usuario',lastName:'Prueba',email:'target@example.com',ci:'CI-TEST',roleId:'driver',role:{id:'driver',name:'DRIVER'},status:'ACTIVE'}]}}:p==='/api/roles'?{data:{roles:[]}}:[]});});
 await page.goto('/dashboard/admin/users');await page.getByTitle('Ver detalle de usuario').click();const detail=page.getByRole('dialog',{name:'Ficha de usuario'});await expect(detail).toContainText('target@example.com');await expect(detail).toContainText('CI-TEST');await expect(detail.getByRole('button')).toHaveCount(1);await detail.getByRole('button',{name:'Cerrar'}).click();await expect(detail).toHaveCount(0);
});
