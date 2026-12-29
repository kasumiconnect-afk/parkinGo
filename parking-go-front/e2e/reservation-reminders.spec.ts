import { test, expect, type Page } from "@playwright/test";
import { reservationReminders } from "../src/modules/reservas/domain/ReservationReminder";
import { BrowserReminderReceipts } from "../src/modules/reservas/infrastructure/BrowserReminderReceipts";
import type {
  BoletaReserva,
  EstadoReserva,
} from "../src/modules/driver/domain/DriverBooking";

test.use({ channel: "chrome" });
const now = Date.parse("2026-12-19T14:00:00Z");
const parkingId = "11111111-2222-4333-8444-555555555555";
const driver = { role: "driver" as const, userId: "reminder-driver" };
function booking(
  minutes = 20,
  changes: Partial<BoletaReserva> = {},
): BoletaReserva {
  return {
    id: "reminder-booking",
    codigoReserva: "TKT-REMINDER",
    qrToken: "test-only",
    total: 10,
    estado: "EN_CURSO",
    modalidad: "HORA",
    estacionamientoId: parkingId,
    estacionamientoNombre: "Parqueo prueba",
    estacionamientoDireccion: "Avenida Prueba",
    clienteId: driver.userId,
    clienteNombre: "Conductor Prueba",
    clienteEmail: "driver@example.test",
    fechaCreacion: new Date(now - 3600000).toISOString(),
    pagos: [],
    detalles: [
      {
        id: "detail-a",
        espacioId: "space-a",
        codigoEspacio: "A-01",
        tipoEspacio: "AUTO",
        vehiculoPlaca: "REM123",
        vehiculoModelo: "Prueba",
        inicioReserva: new Date(now - 3600000).toISOString(),
        finReserva: new Date(now + minutes * 60000).toISOString(),
        precioUnitarioAplicado: 10,
        subtotal: 10,
        estado: "ACTIVO",
        serviciosExtras: [],
        movimientos: [
          {
            id: "entry",
            tipoMovimiento: "ENTRADA",
            fechaHora: new Date(now - 3500000).toISOString(),
          },
        ],
      },
    ],
    ...changes,
  };
}
for (const [minutes, threshold] of [
  [31, null],
  [30, 30],
  [10.01, 30],
  [10, 10],
  [0.01, 10],
  [0, null],
  [-1, null],
] as const)
  test(`umbral exacto: ${minutes} minutos`, () => {
    const result = reservationReminders([booking(minutes)], now, driver);
    expect(result.map((r) => r.threshold)).toEqual(
      threshold === null ? [] : [threshold],
    );
  });
for (const estado of [
  "PENDIENTE_PAGO",
  "CONFIRMADA",
  "COMPLETADA",
  "CANCELADA",
] satisfies EstadoReserva[])
  test(`no recuerda reservas ${estado}`, () =>
    expect(
      reservationReminders([booking(20, { estado })], now, driver),
    ).toEqual([]));
test("entrada, salida, detalle cancelado y fecha inválida son comprobaciones por plaza", () => {
  for (const mode of [
    "no-entry",
    "exit",
    "cancelled",
    "invalid-end",
    "future-entry",
  ]) {
    const row = booking();
    const detail = row.detalles[0];
    if (mode === "no-entry") detail.movimientos = [];
    if (mode === "exit")
      detail.movimientos!.push({
        id: "exit",
        tipoMovimiento: "SALIDA",
        fechaHora: new Date(now - 1000).toISOString(),
      });
    if (mode === "cancelled") detail.estado = "CANCELADO";
    if (mode === "invalid-end") detail.finReserva = "invalid";
    if (mode === "future-entry")
      detail.movimientos![0].fechaHora = new Date(now + 1000).toISOString();
    expect(reservationReminders([row], now, driver), mode).toEqual([]);
  }
});
test("aísla conductor y parqueo asignado, sin heredar datos de otra cuenta", () => {
  expect(
    reservationReminders([booking()], now, { role: "driver", userId: "other" }),
  ).toEqual([]);
  expect(
    reservationReminders([booking()], now, {
      role: "operator",
      userId: "operator",
      parkingId: "other",
    }),
  ).toEqual([]);
  expect(
    reservationReminders([booking()], now, {
      role: "operator",
      userId: "operator",
    }),
  ).toEqual([]);
  expect(
    reservationReminders([booking()], now, {
      role: "operator",
      userId: "operator",
      parkingId,
    }),
  ).toHaveLength(1);
});
test("varias plazas conservan sus propios umbrales y se ordenan por finalización", () => {
  const row = booking();
  row.detalles.push({
    ...row.detalles[0],
    id: "detail-b",
    espacioId: "space-b",
    codigoEspacio: "A-02",
    finReserva: new Date(now + 8 * 60000).toISOString(),
  });
  expect(
    reservationReminders([row], now, driver).map((r) => [
      r.spaceCode,
      r.threshold,
    ]),
  ).toEqual([
    ["A-02", 10],
    ["A-01", 30],
  ]);
});
test("marcas evitan repeticiones, permiten el aviso urgente y distinguen fin y usuario", () => {
  const store = new BrowserReminderReceipts(),
    row = booking();
  const warning = reservationReminders([row], now, driver)[0];
  expect(store.claim(driver.userId, warning, now)).toBe(true);
  expect(store.claim(driver.userId, warning, now)).toBe(false);
  const urgent = reservationReminders([row], now + 11 * 60000, driver)[0];
  expect(store.claim(driver.userId, urgent, now + 11 * 60000)).toBe(true);
  expect(store.claim(driver.userId, warning, now)).toBe(false);
  expect(store.claim("other", warning, now)).toBe(true);
  const changed = booking(25);
  expect(
    store.claim(
      driver.userId,
      reservationReminders([changed], now, driver)[0],
      now,
    ),
  ).toBe(true);
  expect(store.claim(driver.userId, warning, warning.expiresAt)).toBe(false);
});
interface Options {
  role?: "DRIVER" | "PARKING_OPERATOR";
  minutes?: number;
  empty?: boolean;
  failed?: boolean;
  storage?: "blocked" | "corrupt";
  unassigned?: boolean;
  mobile?: boolean;
  profile?: boolean;
}
async function setup(page: Page, options: Options = {}) {
  if (options.mobile) await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date(now) });
  await page.addInitScript(
    ({ role, storage }) => {
      if (!localStorage.getItem("auth-storage")) {
        const user = {
          id: role === "DRIVER" ? "reminder-driver" : "reminder-operator",
          role,
          firstName: "Usuario",
          lastName: "Prueba",
          email: "reminders@example.test",
          isVerified: true,
          status: "ACTIVE",
        };
        localStorage.setItem("parkingo_token", "reminder-token");
        localStorage.setItem(
          "auth-storage",
          JSON.stringify({
            state: { user, token: "reminder-token", isAuthenticated: true },
            version: 0,
          }),
        );
      }
      if (storage === "blocked")
        Object.defineProperty(window, "sessionStorage", {
          get() {
            throw new Error("Storage blocked");
          },
        });
      if (
        storage === "corrupt" &&
        !sessionStorage.getItem("corrupt-initialized")
      ) {
        sessionStorage.setItem(
          "parkingo-reminder-receipts-v1:reminder-driver",
          "{bad",
        );
        sessionStorage.setItem("corrupt-initialized", "yes");
      }
    },
    { role: options.role ?? "DRIVER", storage: options.storage },
  );
  let rows = options.empty ? [] : [booking(options.minutes ?? 20)],
    failed = options.failed ?? false;
  let reads = 0,
    writes = 0;
  await page.route("http://localhost:3001/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.method() !== "GET") writes++;
    if (
      url.pathname === "/api/reservas/mis-reservas" ||
      url.pathname === `/api/reservas/estacionamiento/${parkingId}`
    ) {
      reads++;
      return failed
        ? route.fulfill({ status: 503, json: { message: "Offline" } })
        : route.fulfill({ json: rows });
    }
    if (url.pathname === "/api/estacionamientos/operador/asignado")
      return route.fulfill({
        json: options.unassigned
          ? null
          : {
              id: parkingId,
              nombre: "Parqueo prueba",
              direccion: "Avenida Prueba",
            },
      });
    if (url.pathname.endsWith("/disponibilidad")) {
      const date = url.searchParams.get("fecha")!;
      const start = new Date(date + "T00:00:00-04:00");
      return route.fulfill({
        json: {
          fecha: date,
          inicio: start.toISOString(),
          fin: new Date(start.getTime() + 86400000).toISOString(),
          consultadoEn: new Date(now).toISOString(),
          estacionamiento: { id: parkingId, nombre: "Prueba" },
          plazas: [],
        },
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(
    options.role === "PARKING_OPERATOR"
      ? options.profile
        ? "/dashboard/operator/profile"
        : "/dashboard/operator/reservas"
      : "/dashboard",
  );
  const panel = page.getByRole("region", {
    name: "Recordatorios de estadía",
    exact: true,
  });
  return {
    panel,
    get reads() {
      return reads;
    },
    get writes() {
      return writes;
    },
    get rows() {
      return rows;
    },
    setRows: (value: BoletaReserva[]) => {
      rows = value;
    },
    recover: () => {
      failed = false;
    },
  };
}
const warnings = (page: Page) => page.locator("[data-reservation-reminder]");
test("conductor recibe avisos al cruzar 30 y 10 minutos, sin repetición por actualización", async ({
  page,
}) => {
  const state = await setup(page, { minutes: 31 });
  await expect(
    state.panel.getByRole("button", { name: "Actualizar recordatorios" }),
  ).toBeEnabled();
  await expect(warnings(page)).toHaveCount(0);
  await page.clock.fastForward(60000);
  await expect(warnings(page)).toHaveCount(1);
  await expect(warnings(page)).toContainText("aviso de 30 minutos");
  await expect(state.panel).toContainText("quedan 30 minutos");
  await warnings(page)
    .getByRole("button", { name: "Cerrar", exact: true })
    .click();
  await page.clock.runFor(400);
  await state.panel
    .getByRole("button", { name: "Actualizar recordatorios" })
    .click();
  await expect(
    state.panel.getByRole("button", { name: "Actualizar recordatorios" }),
  ).toBeEnabled();
  await expect(warnings(page)).toHaveCount(0);
  await page.clock.fastForward(20 * 60000);
  await expect(warnings(page)).toHaveCount(1);
  await expect(warnings(page)).toContainText("aviso de 10 minutos");
  await expect(warnings(page)).not.toContainText("aviso de 30 minutos");
  expect(state.writes).toBe(0);
});
test("abrir a ocho minutos emite solo el urgente y recargar conserva la marca", async ({
  page,
}) => {
  const state = await setup(page, { minutes: 8 });
  await expect(warnings(page)).toContainText("aviso de 10 minutos");
  await expect(warnings(page)).toHaveCount(1);
  await expect(state.panel).toContainText("quedan 8 minutos");
  await page.reload();
  await expect(state.panel).toContainText("quedan 8 minutos");
  await expect(warnings(page)).toHaveCount(0);
  const saved = await page.evaluate(() =>
    sessionStorage.getItem("parkingo-reminder-receipts-v1:reminder-driver"),
  );
  expect(saved).not.toContain("REM123");
  expect(saved).not.toContain("TKT-REMINDER");
});
for (const mode of ["exit", "cancel", "complete", "detail-cancel"] as const)
  test(`${mode}: retira recordatorio y toast sin modificar la reserva`, async ({
    page,
  }) => {
    const state = await setup(page);
    await expect(warnings(page)).toHaveCount(1);
    const changed = structuredClone(state.rows[0]);
    if (mode === "exit")
      changed.detalles[0].movimientos!.push({
        id: "exit",
        tipoMovimiento: "SALIDA",
        fechaHora: new Date(now).toISOString(),
      });
    if (mode === "cancel") changed.estado = "CANCELADA";
    if (mode === "complete") changed.estado = "COMPLETADA";
    if (mode === "detail-cancel") changed.detalles[0].estado = "CANCELADO";
    state.setRows([changed]);
    await state.panel
      .getByRole("button", { name: "Actualizar recordatorios" })
      .click();
    await expect(
      state.panel.locator(".reservation-reminders__count"),
    ).toHaveText("0");
    await expect(warnings(page)).toHaveCount(0);
    expect(state.writes).toBe(0);
  });
test("vencimiento retira el recordatorio y conserva el aviso de exceso existente", async ({
  page,
}) => {
  const state = await setup(page, { role: "PARKING_OPERATOR", minutes: 8 });
  await expect(warnings(page)).toHaveCount(1);
  await page.clock.fastForward(8 * 60000);
  await expect(state.panel.locator(".reservation-reminders__count")).toHaveText(
    "0",
  );
  await expect(warnings(page)).toHaveCount(0);
  await expect(page.getByText(/Estadía excedida:/)).toBeVisible();
});
test("operador conserva recordatorios en perfil y puede revisar las reservas", async ({
  page,
}) => {
  const state = await setup(page, {
    role: "PARKING_OPERATOR",
    profile: true,
    minutes: 8,
  });
  await expect(warnings(page)).toContainText("A-01");
  await expect(state.panel).toContainText("quedan 8 minutos");
  await state.panel.getByRole("button", { name: "Revisar estadías" }).click();
  await expect(page).toHaveURL(/operator\/reservas$/);
  await expect(warnings(page)).toHaveCount(1);
});
test("conductor puede ir a sus reservas desde el resumen", async ({ page }) => {
  const state = await setup(page);
  await expect(state.panel).toContainText("quedan 20 minutos");
  await state.panel.getByRole("button", { name: "Revisar estadías" }).click();
  await expect(
    page
      .getByRole("main")
      .getByRole("heading", { name: /Historial|Mis Reservas/i })
      .first(),
  ).toBeVisible();
});
test("sin reservas muestra vacío consultable sin generar avisos", async ({
  page,
}) => {
  const state = await setup(page, { empty: true });
  await state.panel
    .getByRole("button", { name: /Recordatorios de estadía/ })
    .click();
  await expect(state.panel.locator(".reservation-reminders__count")).toHaveText(
    "0",
  );
  await expect(warnings(page)).toHaveCount(0);
});
test("fallo de consulta no emite y permite reintentar", async ({ page }) => {
  const state = await setup(page, { failed: true });
  await page.clock.fastForward(2000);
  await expect(state.panel).toContainText("No disponible");
  await state.panel
    .getByRole("button", { name: /Recordatorios de estadía/ })
    .click();
  await expect(state.panel.getByRole("alert")).toContainText(
    "No se pudieron verificar",
  );
  await expect(warnings(page)).toHaveCount(0);
  state.recover();
  await state.panel
    .getByRole("button", { name: "Actualizar recordatorios", exact: true })
    .click();
  await expect(state.panel).toContainText("quedan 20 minutos");
  await expect(warnings(page)).toHaveCount(1);
});
for (const storage of ["blocked", "corrupt"] as const)
  test(`almacenamiento ${storage} no rompe los avisos ni repite en cada consulta`, async ({
    page,
  }) => {
    const state = await setup(page, { storage });
    await expect(warnings(page)).toHaveCount(1);
    await warnings(page)
      .getByRole("button", { name: "Cerrar", exact: true })
      .click();
    await page.clock.runFor(400);
    await state.panel
      .getByRole("button", { name: "Actualizar recordatorios" })
      .click();
    await expect(
      state.panel.getByRole("button", { name: "Actualizar recordatorios" }),
    ).toBeEnabled();
    await expect(warnings(page)).toHaveCount(0);
  });
test("sin asignación no consulta reservas ni genera recordatorios", async ({
  page,
}) => {
  const state = await setup(page, {
    role: "PARKING_OPERATOR",
    unassigned: true,
  });
  await expect(state.panel).toContainText("Sin asignación");
  expect(state.reads).toBe(0);
  await expect(warnings(page)).toHaveCount(0);
});
test("agrupar varias plazas evita una sucesión de ventanas y conserva la lista", async ({
  page,
}) => {
  const state = await setup(page);
  await expect(warnings(page)).toHaveCount(1);
  const row = booking();
  row.detalles = Array.from({ length: 5 }, (_, i) => ({
    ...row.detalles[0],
    id: `multi-${i}`,
    espacioId: `multi-space-${i}`,
    codigoEspacio: `B-${i}`,
  }));
  state.setRows([row]);
  await state.panel
    .getByRole("button", { name: "Actualizar recordatorios" })
    .click();
  await expect(state.panel.getByRole("listitem")).toHaveCount(5);
  await expect(warnings(page)).toHaveCount(1);
  await expect(warnings(page)).toContainText("5 plazas próximas");
});
test("cambio de cuenta elimina avisos anteriores y no muestra filas ajenas", async ({
  page,
}) => {
  const state = await setup(page);
  await expect(warnings(page)).toHaveCount(1);
  await page.evaluate(async () => {
    const { useAuthStore } = await import("/src/store/useAuthStore.ts");
    const old = useAuthStore.getState().user!;
    useAuthStore
      .getState()
      .loginState({ ...old, id: "other-driver" }, "other-token");
  });
  await expect(warnings(page)).toHaveCount(0);
  await expect(state.panel).not.toContainText("TKT-REMINDER");
});
test("retirar avisos de estadía no borra confirmaciones de otras acciones", async ({
  page,
}) => {
  const state = await setup(page);
  await expect(warnings(page)).toHaveCount(1);
  await page.evaluate(async () => {
    const { showToast } = await import("/src/core/utils/toastr.ts");
    showToast.success("Cambio guardado", "Otra acción");
  });
  const changed = booking(20, { estado: "COMPLETADA" });
  state.setRows([changed]);
  await state.panel
    .getByRole("button", { name: "Actualizar recordatorios" })
    .click();
  await expect(warnings(page)).toHaveCount(0);
  await expect(page.locator("#toast-container .toast-success")).toContainText(
    "Cambio guardado",
  );
});
test("resumen mantiene el diseño en escritorio y móvil", async ({ page }) => {
  const state = await setup(page, {
    role: "PARKING_OPERATOR",
    mobile: true,
    minutes: 8,
  });
  await expect(state.panel).toContainText("quedan 8 minutos");
  await page.clock.runFor(400);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/reminders-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  await expect(state.panel).toContainText("quedan 8 minutos");
  await page.clock.runFor(400);
  await page.screenshot({
    path: "test-results/reminders-desktop.png",
    fullPage: true,
  });
});
