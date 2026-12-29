import {
  documentCsv,
  reservationsDocument,
  operationsDocument,
} from "../src/modules/reservas/domain/ReservationExport";
import { readFile } from "node:fs/promises";
import { operationalReport } from "../src/modules/reservas/domain/OperationalReport";
import { test, expect, type Page } from "@playwright/test";
import {
  filterReservations,
  initialReservationFilters,
  reservationFiltersError,
  type ReservationFilters,
} from "../src/modules/reservas/domain/ReservationFilters";
import type { BoletaReserva } from "../src/modules/driver/domain/DriverBooking";
test.use({ channel: "chrome" });
const now = Date.parse("2026-12-19T14:00:00Z");
const parkingId = "11111111-2222-4333-8444-555555555555";
function booking(
  code: string,
  changes: Partial<BoletaReserva> = {},
): BoletaReserva {
  return {
    id: code,
    codigoReserva: `TKT-${code}`,
    qrToken: "fixture",
    total: 20,
    estado: "PENDIENTE_PAGO",
    modalidad: "HORA",
    estacionamientoId: parkingId,
    estacionamientoNombre: "Parqueo filtros",
    estacionamientoDireccion: "Avenida Prueba",
    clienteId: code,
    clienteNombre: "José Álvarez",
    clienteEmail: "fixture@example.test",
    fechaCreacion: "2026-12-01T12:00:00Z",
    metodoPago: "QR",
    pagos: [
      { id: `pay-${code}`, monto: 20, metodoPago: "QR", estado: "PENDIENTE" },
    ],
    detalles: [
      {
        id: `detail-${code}`,
        espacioId: `space-${code}`,
        codigoEspacio: `A-${code}`,
        tipoEspacio: "AUTO",
        vehiculoPlaca: "1234-ABC",
        inicioReserva: "2026-12-19T09:00:00-04:00",
        finReserva: "2026-12-19T11:00:00-04:00",
        precioUnitarioAplicado: 20,
        subtotal: 20,
        serviciosExtras: [],
        movimientos: [],
      },
    ],
    ...changes,
  };
}
function fixtures(): BoletaReserva[] {
  const a = booking("ALFA");
  const b = booking("BETA", {
    clienteNombre: "Lucía Pérez",
    estado: "CONFIRMADA",
    modalidad: "DIA",
    pagos: [{ id: "p-b", monto: 20, metodoPago: "QR", estado: "COMPLETADO" }],
  });
  b.detalles[0] = {
    ...b.detalles[0],
    vehiculoPlaca: "2222BBB",
    inicioReserva: "2026-12-19T23:00:00-04:00",
    finReserva: "2026-12-21T23:00:00-04:00",
  };
  const c = booking("GAMMA", {
    clienteNombre: "Pedro Rojas",
    estado: "EN_CURSO",
    metodoPago: "EFECTIVO",
    pagos: [
      { id: "p-c", monto: 20, metodoPago: "EFECTIVO", estado: "COMPLETADO" },
    ],
  });
  c.detalles[0] = {
    ...c.detalles[0],
    vehiculoPlaca: "3333CCC",
    inicioReserva: "2026-12-18T09:00:00-04:00",
    finReserva: "2026-12-18T11:00:00-04:00",
    movimientos: [
      {
        id: "entry",
        tipoMovimiento: "ENTRADA",
        fechaHora: "2026-12-18T09:00:00-04:00",
      },
    ],
  };
  const d = booking("DELTA", {
    clienteNombre: "María García",
    estado: "CANCELADA",
    metodoPago: "EFECTIVO",
    pagos: [
      { id: "p-d", monto: 20, metodoPago: "EFECTIVO", estado: "FALLIDO" },
    ],
  });
  d.detalles[0] = {
    ...d.detalles[0],
    vehiculoPlaca: "4444DDD",
    inicioReserva: "2026-12-18T09:00:00-04:00",
    finReserva: "2026-12-18T11:00:00-04:00",
  };
  const e = booking("EPSILON", {
    clienteNombre: "Ángel Suárez",
    estado: "COMPLETADA",
    modalidad: "MES",
    pagos: [{ id: "p-e", monto: 20, metodoPago: "QR", estado: "REEMBOLSADO" }],
  });
  e.detalles[0] = {
    ...e.detalles[0],
    vehiculoPlaca: "5555EEE",
    inicioReserva: "2026-12-01T09:00:00-04:00",
    finReserva: "2026-12-15T11:00:00-04:00",
  };
  const f = booking("ZETA", {
    clienteNombre: "Brayan Quispe",
    estado: "CONFIRMADA",
    metodoPago: "EFECTIVO",
    pagos: [],
  });
  f.detalles[0] = {
    ...f.detalles[0],
    vehiculoPlaca: "6666FFF",
    inicioReserva: "2026-12-20T09:00:00-04:00",
    finReserva: "2026-12-20T11:00:00-04:00",
  };
  const g = booking("ETA", { clienteNombre: "Noemí Castro", pagos: undefined });
  g.detalles[0].vehiculoPlaca = "7777GGG";
  return [a, b, c, d, e, f, g];
}
function find(changes: Partial<ReservationFilters>, rows = fixtures()) {
  return filterReservations(
    rows,
    { ...initialReservationFilters(), ...changes },
    now,
  ).map((r) => r.codigoReserva);
}
for (const [search, codes] of [
  ["  jose   ALVAREZ  ", ["TKT-ALFA"]],
  ["1234abc", ["TKT-ALFA"]],
  ["tkt beta", ["TKT-BETA"]],
  ["a-gamma", ["TKT-GAMMA"]],
  ["noemi", ["TKT-ETA"]],
  ["---", []],
] satisfies [string, string[]][])
  test(`búsqueda normalizada: ${search}`, () =>
    expect(find({ search })).toEqual(codes));
test("todos los estados, modalidades y pagos conservan su significado", () => {
  for (const status of [
    "PENDIENTE_PAGO",
    "CONFIRMADA",
    "EN_CURSO",
    "COMPLETADA",
    "CANCELADA",
  ] as const)
    expect(find({ status })).toEqual(
      fixtures()
        .filter((r) => r.estado === status)
        .map((r) => r.codigoReserva),
    );
  for (const modality of ["HORA", "DIA", "MES"] as const)
    expect(find({ modality })).toEqual(
      fixtures()
        .filter((r) => r.modalidad === modality)
        .map((r) => r.codigoReserva),
    );
  expect(find({ paymentState: "PENDIENTE" })).toEqual(["TKT-ALFA"]);
  expect(find({ paymentState: "COMPLETADO" })).toEqual([
    "TKT-BETA",
    "TKT-GAMMA",
  ]);
  expect(find({ paymentState: "FALLIDO" })).toEqual(["TKT-DELTA"]);
  expect(find({ paymentState: "REEMBOLSADO" })).toEqual(["TKT-EPSILON"]);
  expect(find({ paymentState: "SIN_REGISTRO" })).toEqual(["TKT-ZETA"]);
  expect(find({ paymentState: "NO_DISPONIBLE" })).toEqual(["TKT-ETA"]);
});
test("estado y método deben corresponder al mismo pago, sin inferir cobros por estado de reserva", () => {
  const row = booking("MIX", {
    metodoPago: "EFECTIVO",
    estado: "CONFIRMADA",
    pagos: [
      { id: "failed", monto: 20, metodoPago: "QR", estado: "FALLIDO" },
      { id: "paid", monto: 20, metodoPago: "EFECTIVO", estado: "COMPLETADO" },
    ],
  });
  expect(find({ paymentMethod: "QR" }, [row])).toEqual(["TKT-MIX"]);
  expect(
    find({ paymentMethod: "QR", paymentState: "COMPLETADO" }, [row]),
  ).toEqual([]);
  expect(find({ paymentMethod: "QR", paymentState: "FALLIDO" }, [row])).toEqual(
    ["TKT-MIX"],
  );
  expect(
    find({ paymentState: "COMPLETADO" }, [
      booking("UNPAID", { estado: "CONFIRMADA", pagos: [] }),
    ]),
  ).toEqual([]);
});
test("fecha de uso incluye noches, varios días y permanencia real abierta", () => {
  expect(find({ from: "2026-12-19", to: "2026-12-19" })).toEqual([
    "TKT-ALFA",
    "TKT-BETA",
    "TKT-GAMMA",
    "TKT-ETA",
  ]);
  expect(find({ from: "2026-12-20", to: "2026-12-20" })).toEqual([
    "TKT-BETA",
    "TKT-ZETA",
  ]);
  expect(find({ from: "2026-12-21", to: "2026-12-21" })).toEqual(["TKT-BETA"]);
  expect(
    find({ search: "3333ccc", from: "2026-12-19", to: "2026-12-19" }),
  ).toEqual(["TKT-GAMMA"]);
});
test("límites de medianoche de Bolivia son exclusivos al finalizar e incluyen la fecha hasta completa", () => {
  const row = booking("NIGHT");
  row.detalles[0].inicioReserva = "2026-12-19T03:30:00Z";
  row.detalles[0].finReserva = "2026-12-19T04:00:00Z";
  expect(find({ from: "2026-12-19", to: "2026-12-19" }, [row])).toEqual([]);
  expect(find({ from: "2026-12-18", to: "2026-12-18" }, [row])).toEqual([
    "TKT-NIGHT",
  ]);
  row.detalles[0].inicioReserva = "2026-12-20T03:59:00Z";
  row.detalles[0].finReserva = "2026-12-20T04:00:00Z";
  expect(find({ from: "2026-12-19", to: "2026-12-19" }, [row])).toEqual([
    "TKT-NIGHT",
  ]);
  row.detalles[0].inicioReserva = "2026-12-20T04:00:00Z";
  row.detalles[0].finReserva = "2026-12-20T05:00:00Z";
  expect(find({ to: "2026-12-19" }, [row])).toEqual([]);
});
test("ingreso adelantado y salida tardía se consultan por movimientos reales", () => {
  const row = booking("REAL");
  row.detalles[0].movimientos = [
    {
      id: "entry",
      tipoMovimiento: "ENTRADA",
      fechaHora: "2026-12-18T23:00:00-04:00",
    },
    {
      id: "exit",
      tipoMovimiento: "SALIDA",
      fechaHora: "2026-12-20T02:00:00-04:00",
    },
  ];
  expect(find({ from: "2026-12-18", to: "2026-12-18" }, [row])).toEqual([
    "TKT-REAL",
  ]);
  expect(find({ from: "2026-12-20", to: "2026-12-20" }, [row])).toEqual([
    "TKT-REAL",
  ]);
  expect(find({ from: "2026-12-21" }, [row])).toEqual([]);
});
test("placa y fecha deben coincidir en la misma plaza y se devuelve la reserva completa", () => {
  const row = booking("MULTI");
  const first = row.detalles[0];
  row.detalles.push({
    ...first,
    id: "other",
    espacioId: "other",
    codigoEspacio: "B-02",
    vehiculoPlaca: "OTHER999",
    inicioReserva: "2026-12-20T09:00:00-04:00",
    finReserva: "2026-12-20T11:00:00-04:00",
  });
  expect(
    find({ search: "1234ABC", from: "2026-12-20", to: "2026-12-20" }, [row]),
  ).toEqual([]);
  const matched = filterReservations(
    [row],
    { ...initialReservationFilters(), search: "OTHER999", from: "2026-12-20" },
    now,
  );
  expect(matched[0]).toBe(row);
  expect(matched[0].detalles).toHaveLength(2);
});
test("fechas inválidas y rangos invertidos producen validación y no resultados engañosos", () => {
  for (const values of [
    { from: "2026-02-30" },
    { from: "not-date" },
    { from: "2026-12-20", to: "2026-12-19" },
  ]) {
    const filters = { ...initialReservationFilters(), ...values };
    expect(reservationFiltersError(filters)).not.toBeNull();
    expect(filterReservations(fixtures(), filters, now)).toEqual([]);
  }
});
test("filtrado no modifica filas y combina todos los criterios con AND", () => {
  const rows = fixtures(),
    saved = JSON.stringify(rows);
  expect(
    find(
      {
        search: "lucia",
        from: "2026-12-20",
        to: "2026-12-20",
        modality: "DIA",
        status: "CONFIRMADA",
        paymentMethod: "QR",
        paymentState: "COMPLETADO",
      },
      rows,
    ),
  ).toEqual(["TKT-BETA"]);
  expect(find({ search: "lucia", modality: "HORA" }, rows)).toEqual([]);
  expect(JSON.stringify(rows)).toBe(saved);
});
type Role = "PARKING_OPERATOR" | "PARKING_ADMIN" | "HOST";
async function setup(
  page: Page,
  role: Role = "PARKING_OPERATOR",
  options: {
    empty?: boolean;
    failed?: boolean;
    slow?: boolean;
    mobile?: boolean;
  } = {},
) {
  if (options.mobile) await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(
    ({ role }) => {
      const user = {
        id: "filters-user",
        role,
        firstName: "Usuario",
        lastName: "Prueba",
        email: "filters@example.test",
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
  let rows = options.empty ? [] : fixtures(),
    failed = options.failed ?? false,
    reads = 0,
    writes = 0,
    calendarReads = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("http://localhost:3001/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.method() !== "GET") writes++;
    if (url.pathname === `/api/reservas/estacionamiento/${parkingId}`) {
      reads++;
      if (options.slow) await gate;
      return failed
        ? route.fulfill({ status: 503, json: { message: "Offline" } })
        : route.fulfill({ json: rows });
    }
    if (
      url.pathname === "/api/estacionamientos/operador/asignado" ||
      url.pathname === "/api/estacionamientos/me"
    )
      return route.fulfill({
        json: {
          id: parkingId,
          nombre: "Parqueo filtros",
          direccion: "Avenida Prueba",
        },
      });
    if (url.pathname.endsWith("/disponibilidad")) {
      calendarReads++;
      const date = url.searchParams.get("fecha")!,
        start = new Date(date + "T00:00:00-04:00");
      return route.fulfill({
        json: {
          fecha: date,
          inicio: start.toISOString(),
          fin: new Date(start.getTime() + 86400000).toISOString(),
          consultadoEn: new Date(now).toISOString(),
          estacionamiento: { id: parkingId, nombre: "Parqueo filtros" },
          plazas: [],
        },
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(
    role === "PARKING_OPERATOR"
      ? "/dashboard/operator/reservas"
      : "/dashboard/parking-admin/reservas",
  );
  const toolbar = page.getByRole("region", {
    name: "Filtros de reservas",
    exact: true,
  });
  await expect(toolbar).toBeVisible();
  return {
    toolbar,
    release,
    recover() {
      failed = false;
    },
    fail() {
      failed = true;
    },
    setRows(values: BoletaReserva[]) {
      rows = values;
    },
    get reads() {
      return reads;
    },
    get writes() {
      return writes;
    },
    get calendarReads() {
      return calendarReads;
    },
  };
}
for (const role of [
  "PARKING_OPERATOR",
  "PARKING_ADMIN",
  "HOST",
] satisfies Role[]) {
  test(`${role}: búsqueda, filtros combinados y limpieza`, async ({ page }) => {
    const s = await setup(page, role),
      t = s.toolbar;
    await expect(t.getByRole("status")).toHaveText("Mostrando 7 de 7 reservas");
    await t
      .getByLabel("Buscar reservas", { exact: true })
      .fill("  JOSE   alvarez ");
    await expect(t.getByRole("status")).toHaveText("Mostrando 1 de 7 reservas");
    await t.getByLabel("Buscar reservas", { exact: true }).fill("lucia");
    await t.getByLabel("Uso desde", { exact: true }).fill("2026-12-20");
    await t.getByLabel("Uso hasta", { exact: true }).fill("2026-12-20");
    await t.getByLabel("Modalidad de reserva").selectOption("DIA");
    await t.getByLabel("Estado de reserva").selectOption("CONFIRMADA");
    await t.getByLabel("Método de pago").selectOption("QR");
    await t.getByLabel("Estado de pago").selectOption("COMPLETADO");
    await expect(t.getByRole("status")).toHaveText("Mostrando 1 de 7 reservas");
    const visible =
      role === "PARKING_OPERATOR"
        ? page.getByRole("article", { name: "TKT-BETA", exact: true })
        : page
            .getByRole("table", { name: "Reservas recibidas" })
            .getByRole("row")
            .filter({ hasText: "TKT-BETA" });
    await expect(visible).toBeVisible();
    await t.getByLabel("Estado de reserva").selectOption("CANCELADA");
    await expect(
      page.getByRole("heading", { name: "No hay coincidencias", exact: true }),
    ).toBeVisible();
    await t.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(t.getByRole("status")).toHaveText("Mostrando 7 de 7 reservas");
    expect(s.writes).toBe(0);
  });
  test(`${role}: validación de fechas y separación entre calendario y lista`, async ({
    page,
  }) => {
    const s = await setup(page, role),
      t = s.toolbar;
    await expect(t.getByRole("status")).toHaveText("Mostrando 7 de 7 reservas");
    const cal = page.getByRole("region", {
      name: "Calendario de disponibilidad",
      exact: true,
    });
    const date = cal.getByLabel("Fecha del calendario", { exact: true });
    const previous = await date.inputValue();
    await t.getByLabel("Uso desde").fill("2026-12-20");
    await t.getByLabel("Uso hasta").fill("2026-12-19");
    await expect(t.getByRole("alert")).toContainText("no puede ser posterior");
    await expect(t.getByRole("status")).toHaveText(
      "Revisa las fechas seleccionadas",
    );
    await expect(date).toHaveValue(previous);
    await t.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(t.getByRole("alert")).toHaveCount(0);
    await t.getByLabel("Modalidad de reserva").selectOption("MES");
    await expect(t.getByRole("status")).toHaveText("Mostrando 1 de 7 reservas");
    expect(s.writes).toBe(0);
  });
}
for (const role of ["PARKING_OPERATOR", "PARKING_ADMIN"] satisfies Role[]) {
  test(`${role}: error, reintento y refresco conservan filtros`, async ({
    page,
  }) => {
    const s = await setup(page, role, { failed: true }),
      t = s.toolbar;
    await expect(t.getByRole("status")).toHaveText("Lista no disponible", {
      timeout: 12000,
    });
    await expect(
      page.getByRole("heading", { name: "Todavía no hay reservas" }),
    ).toHaveCount(0);
    await t.getByLabel("Buscar reservas").fill("1234abc");
    s.recover();
    await page
      .getByRole("button", {
        name: "Reintentar lista de reservas",
        exact: true,
      })
      .click();
    await expect(t.getByRole("status")).toHaveText("Mostrando 1 de 7 reservas");
    const updated = fixtures();
    updated[0].estado = "CONFIRMADA";
    s.setRows(updated);
    await t.getByLabel("Estado de reserva").selectOption("PENDIENTE_PAGO");
    await page
      .getByRole("button", {
        name: "Actualizar reservas",
        exact: true,
      })
      .click();
    await expect(t.getByRole("status")).toHaveText("Mostrando 0 de 7 reservas");
    await expect(t.getByLabel("Buscar reservas")).toHaveValue("1234abc");
    expect(s.writes).toBe(0);
  });
  test(`${role}: carga, vacío real y adaptación móvil`, async ({
    page,
  }, testInfo) => {
    const s = await setup(page, role, {
      empty: true,
      slow: true,
      mobile: true,
    });
    await expect(s.toolbar.getByRole("status")).toHaveText(
      "Cargando reservas…",
    );
    s.release();
    await expect(
      page.getByRole("heading", {
        name: "Todavía no hay reservas",
        exact: true,
      }),
    ).toBeVisible();
    await expect(s.toolbar.getByRole("status")).toHaveText(
      "Mostrando 0 de 0 reservas",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("filtros-movil.png"),
      fullPage: true,
    });
  });
}
test("filtrar no altera recordatorios del operador ni las acciones originales de QR y garita", async ({
  page,
}) => {
  const s = await setup(page),
    t = s.toolbar;
  await expect(t.getByRole("status")).toHaveText("Mostrando 7 de 7 reservas");
  const rows = fixtures();
  rows[2].detalles[0].inicioReserva = "2026-12-19T09:00:00-04:00";
  rows[2].detalles[0].finReserva = "2026-12-19T10:20:00-04:00";
  rows[2].detalles[0].movimientos![0].fechaHora = "2026-12-19T09:00:00-04:00";
  s.setRows(rows);
  await page
    .getByRole("button", { name: "Actualizar reservas", exact: true })
    .click();
  const reminder = page.getByRole("region", {
    name: "Recordatorios de estadía",
    exact: true,
  });
  await expect(reminder).toContainText("TKT-GAMMA");
  await t.getByLabel("Buscar reservas").fill("1234abc");
  await expect(
    page.getByRole("article", { name: "TKT-GAMMA", exact: true }),
  ).toHaveCount(0);
  await expect(reminder).toContainText("TKT-GAMMA");
  const article = page.getByRole("article", { name: "TKT-ALFA", exact: true });
  await expect(
    article.getByRole("button", { name: "Revisar transferencia QR" }),
  ).toBeVisible();
  await expect(
    article.getByRole("button", { name: "Validar A-ALFA", exact: true }),
  ).toBeEnabled();
  expect(s.writes).toBe(0);
  await page.screenshot({
    path: "test-results/filtros-operador-escritorio.png",
    fullPage: true,
  });
});

test("los filtros de pago muestran registros y no inventan cobros al confirmar o cancelar", async ({
  page,
}) => {
  const s = await setup(page, "PARKING_ADMIN"),
    t = s.toolbar;
  await expect(t.getByRole("status")).toHaveText("Mostrando 7 de 7 reservas");
  const table = page.getByRole("table", { name: "Reservas recibidas" });
  await t.getByLabel("Estado de pago").selectOption("FALLIDO");
  await expect(t.getByRole("status")).toHaveText("Mostrando 1 de 7 reservas");
  const cancelled = table.getByRole("row").filter({ hasText: "TKT-DELTA" });
  await expect(cancelled).toContainText("Efectivo: fallido");
  await expect(cancelled).not.toContainText("Cobro Asentado");
  await t.getByLabel("Estado de pago").selectOption("SIN_REGISTRO");
  const unpaid = table.getByRole("row").filter({ hasText: "TKT-ZETA" });
  await expect(unpaid).toContainText("Pagos registrados: sin registros");
  await expect(unpaid).not.toContainText("Efectivo Cobrado");
  await t.getByLabel("Estado de pago").selectOption("NO_DISPONIBLE");
  await expect(
    table.getByRole("row").filter({ hasText: "TKT-ETA" }),
  ).toContainText("Pagos registrados: datos no disponibles");
  await t.getByRole("button", { name: "Limpiar filtros" }).click();
  await t.getByLabel("Buscar reservas").fill("1234abc");
  await expect(
    table
      .getByRole("row")
      .filter({ hasText: "TKT-ALFA" })
      .getByRole("button", { name: "Revisar transferencia QR" }),
  ).toBeVisible();
  expect(s.writes).toBe(0);
  await page.screenshot({
    path: "test-results/filtros-admin-escritorio.png",
    fullPage: true,
  });
});

test("reporte operativo suma pagos completados y separa saldos, reembolsos y movimientos", () => {
  const rows = fixtures().filter((row) => row.codigoReserva !== "TKT-ETA");
  const r = operationalReport(rows, now);
  expect(r).toMatchObject({
    cash: 20,
    qr: 20,
    totalRecaudado: 40,
    refunds: 20,
    totalPorCobrar: 40,
    pendientesCount: 2,
    entries: 1,
    exits: 0,
    inside: 1,
    confirmadasCount: 3,
  });
  rows[0].pagos!.push({
    id: "partial",
    monto: 5,
    metodoPago: "EFECTIVO",
    estado: "COMPLETADO",
  });
  expect(operationalReport(rows, now)).toMatchObject({
    totalRecaudado: 45,
    totalPorCobrar: 35,
  });
});
test("reportes no inventan importes con pagos ausentes, inválidos o duplicados", () => {
  expect(operationalReport(fixtures(), now).totalRecaudado).toBeNull();
  for (const value of [-1, NaN, Infinity]) {
    const row = booking("BAD");
    row.pagos![0].monto = value;
    expect(operationalReport([row], now).cash).toBeNull();
  }
  const row = booking("DUP");
  row.pagos!.push(row.pagos![0]);
  expect(operationalReport([row], now).missing).toBe(1);
  expect(operationalReport([], now)).toMatchObject({
    totalRecaudado: 0,
    totalPorCobrar: 0,
    inside: 0,
  });
});
test("reporte conserva centavos, no cobra cancelaciones y no da por salido un vehículo por vencer", () => {
  const row = booking("CENTS", {
    estado: "CANCELADA",
    total: 99,
    pagos: [
      { id: "one", monto: 0.1, metodoPago: "EFECTIVO", estado: "COMPLETADO" },
      { id: "two", monto: 0.2, metodoPago: "QR", estado: "COMPLETADO" },
    ],
  });
  row.detalles[0].movimientos = [
    {
      id: "entry",
      tipoMovimiento: "ENTRADA",
      fechaHora: "2026-12-18T12:00:00Z",
    },
  ];
  expect(operationalReport([row], now)).toMatchObject({
    totalRecaudado: 0.3,
    totalPorCobrar: 0,
    inside: 1,
  });
  row.detalles[0].movimientos.push({
    id: "exit",
    tipoMovimiento: "SALIDA",
    fechaHora: "2026-12-19T12:00:00Z",
  });
  expect(operationalReport([row], now)).toMatchObject({
    entries: 1,
    exits: 1,
    inside: 0,
  });
});
for (const role of ["PARKING_OPERATOR", "PARKING_ADMIN"] satisfies Role[])
  test(`${role}: reporte operativo real e independiente de la búsqueda`, async ({
    page,
  }) => {
    const s = await setup(page, role);
    await expect(s.toolbar.getByRole("status")).toHaveText(
      "Mostrando 7 de 7 reservas",
    );
    const report = page.getByRole("group", {
      name: "Reporte operativo",
      exact: true,
    });
    await report.locator("summary").click();
    await expect(report).toContainText("Faltan datos válidos");
    s.setRows(fixtures().filter((row) => row.codigoReserva !== "TKT-ETA"));
    await page
      .getByRole("button", { name: "Actualizar reservas", exact: true })
      .click();
    await expect(report.getByRole("status")).toHaveCount(0);
    await expect(
      report
        .locator("div")
        .filter({ has: page.locator("dt", { hasText: "Efectivo completado" }) })
        .locator("dd"),
    ).toHaveText("Bs. 20.00");
    await expect(
      report
        .locator("div")
        .filter({ has: page.locator("dt", { hasText: "QR confirmado" }) })
        .locator("dd"),
    ).toHaveText("Bs. 20.00");
    await s.toolbar.getByLabel("Buscar reservas").fill("no existe");
    await expect(s.toolbar.getByRole("status")).toHaveText(
      "Mostrando 0 de 6 reservas",
    );
    await expect(report).toContainText("Bs. 20.00");
    if (role === "PARKING_ADMIN")
      await expect(
        page
          .getByText("Pagos completados registrados", { exact: true })
          .locator(".."),
      ).toContainText("Bs. 40.00");
    expect(s.writes).toBe(0);
  });

test("CSV conserva Unicode, comillas, campos multilínea y representa cantidades una vez por reserva", () => {
  const row = booking("CSV", { clienteNombre: 'José; "Álvarez"' });
  row.detalles.push({
    ...row.detalles[0],
    id: "second",
    codigoEspacio: "B-02",
  });
  const doc = reservationsDocument([row], initialReservationFilters(), 7, now),
    csv = documentCsv(doc);
  expect(doc.rows).toHaveLength(1);
  expect(doc.rows[0][4]).toContain("\n");
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain('José; ""Álvarez""');
  expect(csv).not.toContain("fixture@example.test");
  expect(csv).not.toContain("qrToken");
  for (const text of ["=1+1", " +1", "\t@SUM(1)", "-1"]) {
    doc.rows = [[text]];
    expect(documentCsv(doc)).toContain(`"'${text}"`);
  }
  const empty = reservationsDocument([], initialReservationFilters(), 7, now);
  expect(empty.rows).toHaveLength(0);
  expect(empty.metadata.join(" ")).toContain("0 de 7");
});
for (const role of ["PARKING_ADMIN", "PARKING_OPERATOR"] satisfies Role[])
  test(`${role}: CSV filtrado y vista imprimible contienen las mismas reservas`, async ({
    page,
  }) => {
    const s = await setup(page, role);
    await expect(s.toolbar.getByRole("status")).toHaveText(
      "Mostrando 7 de 7 reservas",
    );
    await s.toolbar.getByLabel("Buscar reservas").fill("jose");
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Descargar CSV de reservas filtradas",
        exact: true,
      })
      .click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("parkingo-reservas-filtradas.csv");
    const csv = await readFile((await file.path())!, "utf8");
    expect(csv).toContain("TKT-ALFA");
    expect(csv).not.toContain("TKT-BETA");
    expect(csv).toContain("1 de 7");
    const popupEvent = page.waitForEvent("popup");
    await page
      .getByRole("button", {
        name: "Vista imprimible de reservas filtradas",
        exact: true,
      })
      .click();
    const popup = await popupEvent;
    await expect(
      popup.getByRole("heading", { name: "ParkinGo · Reservas filtradas" }),
    ).toBeVisible();
    await expect(popup.getByRole("table")).toContainText("TKT-ALFA");
    await expect(popup.getByRole("table")).not.toContainText("TKT-BETA");
    await expect(popup.locator("body")).toContainText(
      "No es una factura fiscal",
    );
    await popup.evaluate(() => {
      window.print = () => {
        document.body.dataset.printRequested = "yes";
      };
    });
    await popup
      .getByRole("button", { name: "Imprimir o guardar como PDF" })
      .click();
    await expect(popup.locator("body")).toHaveAttribute(
      "data-print-requested",
      "yes",
    );
    await popup.emulateMedia({ media: "print" });
    await expect(
      popup.getByRole("button", { name: "Imprimir o guardar como PDF" }),
    ).toBeHidden();
    expect(s.writes).toBe(0);
    await popup.close();
  });
test("reporte operativo exporta el alcance completo y conserva datos no disponibles", async ({
  page,
}) => {
  const s = await setup(page);
  await expect(s.toolbar.getByRole("status")).toHaveText(
    "Mostrando 7 de 7 reservas",
  );
  await s.toolbar.getByLabel("Buscar reservas").fill("no coincide");
  const report = page.getByRole("group", {
    name: "Reporte operativo",
    exact: true,
  });
  await report.locator("summary").click();
  const download = page.waitForEvent("download");
  await report
    .getByRole("button", {
      name: "Descargar CSV de reporte operativo",
      exact: true,
    })
    .click();
  const file = await download;
  const csv = await readFile((await file.path())!, "utf8");
  expect(csv).toContain("todas las 7 reservas");
  expect(csv).toContain("No disponible");
  const popupEvent = page.waitForEvent("popup");
  await report
    .getByRole("button", {
      name: "Vista imprimible de reporte operativo",
      exact: true,
    })
    .click();
  const popup = await popupEvent;
  await expect(popup.getByRole("table")).toContainText("No disponible");
  await expect(popup.getByRole("table")).toContainText("Vehículos dentro");
  expect(
    operationsDocument(fixtures(), now).rows.find(
      (row) => row[0] === "Total cobrado completado",
    )?.[1],
  ).toBe("No disponible");
  await popup.screenshot({
    path: "test-results/reporte-operativo-imprimible.png",
    fullPage: true,
  });
  await popup.close();
});
test("exportación se deshabilita con error o fechas inválidas y permite CSV vacío válido", async ({
  page,
}) => {
  const s = await setup(page, "PARKING_ADMIN", { failed: true });
  const csv = page.getByRole("button", {
    name: "Descargar CSV de reservas filtradas",
    exact: true,
  });
  await expect(csv).toBeDisabled();
  await expect(s.toolbar.getByRole("status")).toHaveText("Lista no disponible");
  s.recover();
  await page
    .getByRole("button", { name: "Reintentar lista de reservas" })
    .click();
  await expect(csv).toBeEnabled();
  await s.toolbar.getByLabel("Uso desde").fill("2026-12-20");
  await s.toolbar.getByLabel("Uso hasta").fill("2026-12-19");
  await expect(csv).toBeDisabled();
  await s.toolbar.getByRole("button", { name: "Limpiar filtros" }).click();
  await s.toolbar.getByLabel("Buscar reservas").fill("sin coincidencias");
  await expect(csv).toBeEnabled();
  const event = page.waitForEvent("download");
  await csv.click();
  const file = await event;
  expect(await readFile((await file.path())!, "utf8")).toContain("0 de 7");
});
test("vista imprimible trata nombres como texto y comunica ventanas bloqueadas", async ({
  page,
}) => {
  const s = await setup(page);
  await expect(s.toolbar.getByRole("status")).toHaveText(
    "Mostrando 7 de 7 reservas",
  );
  const rows = fixtures();
  rows[0].clienteNombre = "<img src=x onerror=alert(1)>";
  s.setRows(rows);
  await page
    .getByRole("button", { name: "Actualizar reservas", exact: true })
    .click();
  await s.toolbar.getByLabel("Buscar reservas").fill("TKT-ALFA");
  const event = page.waitForEvent("popup");
  await page
    .getByRole("button", {
      name: "Vista imprimible de reservas filtradas",
      exact: true,
    })
    .click();
  const popup = await event;
  await expect(popup.getByRole("table")).toContainText(
    "<img src=x onerror=alert(1)>",
  );
  await expect(popup.locator("img")).toHaveCount(0);
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();
  await page.evaluate(() => {
    window.open = () => null;
  });
  await page
    .getByRole("button", {
      name: "Vista imprimible de reservas filtradas",
      exact: true,
    })
    .click();
  await expect(page.getByText(/No se pudo generar el documento/)).toBeVisible();
});
