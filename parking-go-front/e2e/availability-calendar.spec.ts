import { test, expect, type Page } from "@playwright/test";
import type {
  AvailabilityCalendar,
  CalendarInterval,
} from "../src/modules/reservas/domain/Disponibilidad";
import {
  boliviaDate,
  calendarEntry,
  moveCalendarDate,
  validCalendarDate,
} from "../src/modules/reservas/domain/availabilityCalendar";

test.use({ channel: "chrome" });
const parkingId = "11111111-2222-4333-8444-555555555555";
const date = "2026-12-19";
const bounds = {
  inicio: "2026-12-19T04:00:00.000Z",
  fin: "2026-12-20T04:00:00.000Z",
  consultadoEn: "2026-12-19T14:00:00.000Z",
};
function interval(changes: Partial<CalendarInterval> = {}): CalendarInterval {
  return {
    id: "detail",
    reservaId: "reservation",
    codigoReserva: "TKT-CONFIRMADA",
    estadoReserva: "CONFIRMADA",
    estadoDetalle: "ACTIVO",
    modalidad: "HORA",
    inicioReserva: "2026-12-19T12:00:00.000Z",
    finReserva: "2026-12-19T16:00:00.000Z",
    entradaReal: null,
    salidaReal: null,
    clienteNombre: "Conductor Prueba",
    vehiculoPlaca: "TEST123",
    ...changes,
  };
}
function calendar(fecha = date): AvailabilityCalendar {
  const start = new Date(fecha + "T00:00:00-04:00");
  return {
    fecha,
    inicio: start.toISOString(),
    fin: new Date(start.getTime() + 86400000).toISOString(),
    consultadoEn: bounds.consultadoEn,
    estacionamiento: { id: parkingId, nombre: "Parqueo calendario" },
    plazas: [
      {
        id: "space-a",
        codigo: "A-01",
        nivelId: "pb",
        nivelCodigo: "PB",
        estadoActual: "RESERVADO",
        tipo: "AUTO",
        modalidad: "HORA",
        intervalos: [interval()],
      },
      {
        id: "space-b",
        codigo: "A-02",
        nivelId: "pb",
        nivelCodigo: "PB",
        estadoActual: "OCUPADO",
        tipo: "AUTO",
        modalidad: "HORA",
        intervalos: [
          interval({
            id: "late",
            codigoReserva: "TKT-RETRASO",
            estadoReserva: "EN_CURSO",
            inicioReserva: "2026-12-17T12:00:00.000Z",
            finReserva: "2026-12-17T14:00:00.000Z",
            entradaReal: "2026-12-17T12:05:00.000Z",
          }),
        ],
      },
      {
        id: "space-c",
        codigo: "B-01",
        nivelId: "n1",
        nivelCodigo: "N1",
        estadoActual: "DISPONIBLE",
        tipo: "AUTO",
        modalidad: "DIA",
        intervalos: [
          interval({
            id: "daily",
            codigoReserva: "TKT-DIARIA",
            modalidad: "DIA",
            inicioReserva: "2026-12-18T22:00:00.000Z",
            finReserva: "2026-12-20T22:00:00.000Z",
          }),
        ],
      },
      {
        id: "space-d",
        codigo: "B-02",
        nivelId: "n1",
        nivelCodigo: "N1",
        estadoActual: "DISPONIBLE",
        tipo: "AUTO",
        modalidad: "HORA",
        intervalos: [],
      },
      {
        id: "space-e",
        codigo: "B-03",
        nivelId: "n1",
        nivelCodigo: "N1",
        estadoActual: "MANTENIMIENTO",
        tipo: "AUTO",
        modalidad: "HORA",
        intervalos: [],
      },
      {
        id: "space-f",
        codigo: "B-04",
        nivelId: "n1",
        nivelCodigo: "N1",
        estadoActual: "DISPONIBLE",
        tipo: "AUTO",
        modalidad: "HORA",
        intervalos: [
          interval({
            id: "cancelled",
            codigoReserva: "TKT-CANCELADA",
            estadoReserva: "CANCELADA",
            estadoDetalle: "CANCELADO",
          }),
        ],
      },
      {
        id: "space-g",
        codigo: "B-05",
        nivelId: "n1",
        nivelCodigo: "N1",
        estadoActual: "DISPONIBLE",
        tipo: "AUTO",
        modalidad: "HORA",
        intervalos: [
          interval({
            id: "closed",
            codigoReserva: "TKT-FINALIZADA",
            estadoReserva: "COMPLETADA",
            entradaReal: "2026-12-19T12:00:00Z",
            salidaReal: "2026-12-19T13:00:00Z",
          }),
        ],
      },
    ],
  };
}
test("dominio: valida fechas y cruza meses en hora de Bolivia", () => {
  expect(validCalendarDate("2026-02-30")).toBe(false);
  expect(validCalendarDate("2028-02-29")).toBe(true);
  expect(moveCalendarDate("2026-12-31", 1)).toBe("2027-01-01");
  expect(boliviaDate(new Date("2026-12-20T02:00:00Z"))).toBe(date);
});
test("dominio: los límites son exclusivos, sin horas falsas en medianoche", () => {
  expect(
    calendarEntry(interval({ finReserva: bounds.inicio }), bounds).segments,
  ).toEqual([]);
  expect(
    calendarEntry(
      interval({
        inicioReserva: bounds.fin,
        finReserva: "2026-12-20T05:00:00Z",
      }),
      bounds,
    ).segments,
  ).toEqual([]);
  const segments = calendarEntry(
    interval({
      inicioReserva: "2026-12-18T22:00:00Z",
      finReserva: "2026-12-19T06:00:00Z",
    }),
    bounds,
  ).segments;
  expect(segments).toHaveLength(1);
  expect(segments[0].left).toBe(0);
  expect(segments[0].width).toBeCloseTo(100 / 12);
});
test("dominio: una diaria cubre las 24 horas visibles sin cambiar su tarifa", () => {
  const item = calendar(date).plazas[2].intervalos[0];
  const result = calendarEntry(item, bounds);
  expect(result.segments[0].width).toBe(100);
  expect(result.segments[0].kind).toBe("confirmed");
});
test("dominio: una estadía antigua sigue ocupada y no presupone salida futura", () => {
  const result = calendarEntry(calendar().plazas[1].intervalos[0], bounds);
  expect(result.segments.map((s) => s.kind)).toEqual(["overstay", "release"]);
  expect(result.segments[1].end).toBe(bounds.fin);
  expect(result.segments[1].label).toContain("sin hora de liberación");
});
test("dominio: la salida real cierra la ocupación aunque quede tiempo contratado", () => {
  const result = calendarEntry(
    interval({
      estadoReserva: "COMPLETADA",
      entradaReal: "2026-12-19T12:00:00Z",
      salidaReal: "2026-12-19T13:00:00Z",
    }),
    bounds,
  );
  expect(result.segments.map((s) => s.kind)).toEqual(["occupied"]);
  expect(result.segments[0].end).toBe("2026-12-19T13:00:00.000Z");
});
test("dominio: canceladas no bloquean y una entrada sin salida prevalece sobre cancelación", () => {
  expect(
    calendarEntry(interval({ estadoReserva: "CANCELADA" }), bounds).segments[0]
      .kind,
  ).toBe("cancelled");
  expect(
    calendarEntry(
      interval({
        estadoReserva: "CANCELADA",
        entradaReal: "2026-12-19T12:00:00Z",
      }),
      bounds,
    ).segments.some((s) => s.kind === "release"),
  ).toBe(true);
});
async function setup(
  page: Page,
  role = "PARKING_OPERATOR",
  options: { empty?: boolean; failed?: boolean; unassigned?: boolean } = {},
) {
  await page.clock.setFixedTime(new Date(bounds.consultadoEn));
  await page.addInitScript(
    ({ role }) => {
      const user = {
        id: "calendar-user",
        role,
        firstName: "Usuario",
        lastName: "Prueba",
        email: "calendar@example.test",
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
  let failed = options.failed ?? false;
  const requests: string[] = [];
  await page.route("http://localhost:3001/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/disponibilidad")) {
      requests.push(url.searchParams.get("fecha") ?? "");
      if (failed)
        return route.fulfill({
          status: 503,
          json: { message: "Calendario no disponible. Reintenta la consulta." },
        });
      const payload = calendar(url.searchParams.get("fecha") ?? date);
      if (options.empty) payload.plazas = [];
      return route.fulfill({ json: payload });
    }
    if (
      url.pathname === "/api/estacionamientos/operador/asignado" ||
      url.pathname === "/api/estacionamientos/me"
    )
      return route.fulfill({
        json: options.unassigned
          ? null
          : {
              id: parkingId,
              nombre: "Parqueo calendario",
              direccion: "Avenida Prueba",
            },
      });
    return route.fulfill({ json: [] });
  });
  await page.goto(
    role === "PARKING_OPERATOR"
      ? "/dashboard/operator/reservas"
      : "/dashboard/parking-admin/reservas",
  );
  return {
    requests,
    recover: () => {
      failed = false;
    },
  };
}
for (const role of ["PARKING_OPERATOR", "PARKING_ADMIN", "HOST"])
  test(`${role}: integra el calendario y muestra las plazas vacías`, async ({
    page,
  }) => {
    await setup(page, role);
    const section = page.getByRole("region", {
      name: "Calendario de disponibilidad",
      exact: true,
    });
    await expect(section.getByRole("table")).toBeVisible();
    await expect(
      section.getByRole("rowheader", { name: /B-02/ }),
    ).toBeVisible();
    await expect(
      section.getByText("Sin reservas registradas en esta fecha", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      section.getByText("En mantenimiento actualmente", { exact: true }),
    ).toBeVisible();
  });
test("filtros por nivel y plaza y navegación por fechas", async ({ page }) => {
  const state = await setup(page);
  const section = page.getByRole("region", {
    name: "Calendario de disponibilidad",
    exact: true,
  });
  await expect(section.getByRole("table")).toBeVisible();
  await section.getByLabel("Nivel", { exact: true }).selectOption("n1");
  await expect(section.getByRole("rowheader", { name: /A-01/ })).toHaveCount(0);
  await section.getByLabel("Plaza", { exact: true }).selectOption("space-d");
  await expect(section.getByRole("rowheader")).toHaveCount(1);
  await section
    .getByRole("button", { name: "Día siguiente", exact: true })
    .click();
  await expect(section.getByRole("table")).toHaveAccessibleName(/2026-12-20/);
  expect(state.requests).toContain("2026-12-20");
  await section.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(section.getByLabel("Fecha del calendario")).toHaveValue(date);
});
test("detalles de reserva y fecha completa al cruzar medianoche", async ({
  page,
}) => {
  await setup(page);
  const section = page.getByRole("region", {
    name: "Calendario de disponibilidad",
    exact: true,
  });
  await section
    .getByRole("button", { name: /TKT-DIARIA · Reserva confirmada/ })
    .click();
  const detail = section.getByRole("complementary", {
    name: "Detalle de reserva seleccionada",
  });
  await expect(detail).toBeFocused();
  await expect(detail).toContainText("Conductor Prueba");
  await expect(detail).toContainText("18/12/26");
  await expect(detail).toContainText("20/12/26");
  await detail.getByRole("button", { name: "Cerrar detalle" }).click();
  await expect(detail).toHaveCount(0);
});
test("retraso y salida pendiente no se muestran libres; historial cancelado se puede ocultar", async ({
  page,
}) => {
  await setup(page);
  const section = page.getByRole("region", {
    name: "Calendario de disponibilidad",
    exact: true,
  });
  await expect(
    section.getByRole("button", { name: /TKT-RETRASO · Salida pendiente/ }),
  ).toBeVisible();
  await expect(
    section.getByRole("button", { name: /TKT-CANCELADA · Cancelada/ }),
  ).toBeVisible();
  await expect(
    section.getByRole("button", { name: /TKT-FINALIZADA/ }),
  ).toBeVisible();
  await section.getByLabel("Mostrar canceladas y finalizadas").uncheck();
  await expect(
    section.getByRole("button", { name: /TKT-FINALIZADA/ }),
  ).toHaveCount(0);
  await expect(
    section.getByRole("button", { name: /TKT-CANCELADA/ }),
  ).toHaveCount(0);
  await expect(
    section.getByRole("button", { name: /TKT-RETRASO · Salida pendiente/ }),
  ).toBeVisible();
});
test("fallo de red muestra error y reintento, sin inventar disponibilidad vacía", async ({
  page,
}) => {
  const state = await setup(page, "PARKING_OPERATOR", { failed: true });
  const section = page.getByRole("region", {
    name: "Calendario de disponibilidad",
    exact: true,
  });
  await expect(section.getByRole("alert")).toContainText(
    "No se pudo cargar el calendario",
  );
  await expect(section.getByRole("table")).toHaveCount(0);
  state.recover();
  await section.getByRole("button", { name: "Reintentar calendario" }).click();
  await expect(section.getByRole("table")).toBeVisible();
});
test("parqueo sin plazas informa vacío y operador sin asignación no consulta", async ({
  page,
}) => {
  await setup(page, "PARKING_OPERATOR", { empty: true });
  await expect(
    page.getByText("Este parqueo todavía no tiene plazas registradas."),
  ).toBeVisible();
});
test("operador sin asignación no consulta el calendario", async ({ page }) => {
  const state = await setup(page, "PARKING_OPERATOR", { unassigned: true });
  await expect(page.getByText(/No tienes un parqueo asignado/)).toBeVisible();
  expect(state.requests).toHaveLength(0);
});
test("diseño de escritorio y móvil conserva la tabla dentro de su desplazamiento", async ({
  page,
}) => {
  await setup(page);
  const section = page.getByRole("region", {
    name: "Calendario de disponibilidad",
    exact: true,
  });
  await expect(section.getByRole("table")).toBeVisible();
  await page.screenshot({
    path: "test-results/calendar-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(section.getByRole("table")).toBeVisible();
  await expect
    .poll(async () => (await section.boundingBox())?.x ?? 999)
    .toBeLessThan(30);
  await expect(section.getByLabel("Fecha del calendario")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/calendar-mobile.png",
    fullPage: true,
  });
});
