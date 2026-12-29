import { test, expect, type Page } from "@playwright/test";
test.use({ channel: "chrome" });
const id = "11111111-2222-4333-8444-555555555555",
  space = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
type BookingBody = {
  modalidad: "HORA" | "DIA";
  metodoPago: string;
  estacionamientoId: string;
  espacios: { espacioId: string; inicioReserva: string; finReserva: string }[];
};
async function setup(
  page: Page,
  options: {
    onlyDay?: boolean;
    onlyHour?: boolean;
    failQuote?: boolean;
    slow?: boolean;
  } = {},
) {
  await page.addInitScript(() => {
    const user = {
      id: "driver-test",
      role: "DRIVER",
      firstName: "Conductor",
      lastName: "Prueba",
      email: "driver@example.com",
      isVerified: true,
      status: "ACTIVE",
    };
    localStorage.setItem("parkingo_token", "test-token");
    localStorage.setItem(
      "auth-storage",
      JSON.stringify({
        state: { user, token: "test-token", isAuthenticated: true },
        version: 0,
      }),
    );
  });
  const rates = [
    ...(!options.onlyDay ? [{ id: "hour", modalidad: "HORA", monto: 5 }] : []),
    ...(!options.onlyHour ? [{ id: "day", modalidad: "DIA", monto: 40 }] : []),
  ];
  const parking = {
    id,
    nombre: "Parqueo diario",
    direccion: "Av. Prueba",
    latitud: -17.78,
    longitud: -63.18,
    espaciosDisponibles: 1,
    totalEspacios: 1,
    precioHora: options.onlyDay ? 0 : 5,
    fotos: [],
    horarios: [],
    tarifas: rates,
    serviciosExtras: [],
    espacios: [
      {
        id: space,
        codigoEspacio: "A-1",
        tipo: "AUTO",
        nivel: "PB",
        estado: "DISPONIBLE",
      },
    ],
  };
  let created: BookingBody | null = null;
  const quotes: { modalidad: string; espacios: { duracionHoras: number }[] }[] =
    [];
  function booking() {
    const body = created!;
    return {
      id: "day-booking",
      codigoReserva: "DAY-TEST",
      modalidad: body.modalidad,
      metodoPago: body.metodoPago,
      estado: "PENDIENTE_PAGO",
      qrToken: "PARKINGO:ACCESS:TEST",
      total:
        body.modalidad === "DIA"
          ? (40 *
              (Date.parse(body.espacios[0].finReserva) -
                Date.parse(body.espacios[0].inicioReserva))) /
            86400000
          : 10,
      estacionamientoId: id,
      estacionamientoNombre: parking.nombre,
      estacionamientoDireccion: parking.direccion,
      clienteNombre: "Conductor Prueba",
      clienteId: "driver-test",
      fechaCreacion: new Date().toISOString(),
      detalles: body.espacios.map((item) => ({
        ...item,
        codigoEspacio: "A-1",
        tipoEspacio: "AUTO",
        precioUnitarioAplicado: body.modalidad === "DIA" ? 40 : 5,
        subtotal: 80,
        serviciosExtras: [],
        movimientos: [],
      })),
    };
  }
  await page.route("http://localhost:3001/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      path === "/api/public/estacionamientos" ||
      path === "/api/estacionamientos/catalogo"
    )
      return route.fulfill({ json: [parking] });
    if (path === "/api/vehiculos/mis-vehiculos")
      return route.fulfill({
        json: [
          {
            id: "vehicle-test",
            placa: "DEMO123",
            modelo: "Demo",
            color: "Gris",
            tipo: "SEDAN",
            esPredeterminado: true,
          },
        ],
      });
    if (path === "/api/reservas/mis-reservas")
      return route.fulfill({ json: created ? [booking()] : [] });
    if (path === "/api/reservas/cotizar") {
      const body = route.request().postDataJSON() as {
        modalidad: string;
        espacios: { duracionHoras: number }[];
      };
      quotes.push(body);
      if (options.slow)
        await new Promise((resolve) => setTimeout(resolve, 900));
      if (options.failQuote)
        return route.fulfill({
          status: 400,
          json: { message: "El parqueo no tiene una tarifa diaria vigente." },
        });
      return route.fulfill({
        json: {
          estacionamientoNombre: parking.nombre,
          detallesEspacios: [],
          totalGeneral:
            body.espacios[0].duracionHoras *
            (body.modalidad === "DIA" ? 40 / 24 : 5),
        },
      });
    }
    if (path === "/api/reservas" && route.request().method() === "POST") {
      created = route.request().postDataJSON() as BookingBody;
      return route.fulfill({ status: 201, json: booking() });
    }
    return route.fulfill({ json: [] });
  });
  return {
    get created() {
      return created;
    },
    quotes,
  };
}
async function open(page: Page) {
  await page.goto(`/dashboard?reservar=${id}`);
  const dialog = page.getByRole("dialog", { name: "Reservar parqueo" });
  await expect(dialog).toBeVisible();
  return dialog;
}
const submitName = /Emitir Boleta y Reservar/;
test("dos días usan tarifa diaria, fechas de 48 horas y ticket en días", async ({
  page,
}) => {
  const state = await setup(page);
  const dialog = await open(page);
  await dialog.getByRole("radio", { name: "Por día", exact: true }).check();
  await dialog.getByLabel("Cantidad de días", { exact: true }).fill("2");
  await expect(dialog.getByRole("button", { name: submitName })).toBeEnabled();
  await expect(
    dialog.getByText("Bs 80.00", { exact: true }).last(),
  ).toBeVisible();
  await dialog.getByRole("button", { name: submitName }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.created?.modalidad).toBe("DIA");
  expect(
    Date.parse(state.created!.espacios[0].finReserva) -
      Date.parse(state.created!.espacios[0].inicioReserva),
  ).toBe(48 * 3600000);
  await expect(
    page.getByText("2 Días (24 h por día)", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Base: Bs. 40.00 / día", { exact: true }),
  ).toBeVisible();
});
test("alternar hora y día cotiza con unidades correctas sin conservar precio anterior", async ({
  page,
}) => {
  const state = await setup(page, { slow: true });
  const dialog = await open(page);
  await expect(dialog.getByRole("button", { name: submitName })).toBeEnabled();
  await dialog.getByRole("radio", { name: "Por día", exact: true }).check();
  await dialog.getByLabel("Cantidad de días").fill("3");
  await expect(dialog.getByRole("button", { name: submitName })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: submitName })).toBeEnabled();
  await expect(
    dialog.getByText("Bs 120.00", { exact: true }).last(),
  ).toBeVisible();
  await dialog.getByRole("radio", { name: "Por hora", exact: true }).check();
  await dialog.getByRole("button", { name: "4h", exact: true }).click();
  await expect(dialog.getByRole("button", { name: submitName })).toBeEnabled();
  expect(state.quotes.at(-1)).toMatchObject({
    modalidad: "HORA",
    espacios: [{ duracionHoras: 4 }],
  });
  await expect(
    dialog.getByText("Bs 20.00", { exact: true }).last(),
  ).toBeVisible();
});
test("parqueo solo diario permite iniciar reserva desde el detalle público", async ({
  page,
}) => {
  await setup(page, { onlyDay: true });
  await page.goto(`/parqueos/${id}`);
  await page.getByRole("link", { name: /Reservar/ }).click();
  const dialog = page.getByRole("dialog", { name: "Reservar parqueo" });
  await expect(
    dialog.getByRole("radio", { name: "Por día", exact: true }),
  ).toBeChecked();
  await expect(
    dialog.getByRole("radio", { name: "Por hora", exact: true }),
  ).toHaveCount(0);
});
test("parqueo solo horario conserva horas y no ofrece día", async ({
  page,
}) => {
  const state = await setup(page, { onlyHour: true });
  const dialog = await open(page);
  await expect(
    dialog.getByRole("radio", { name: "Por día", exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: submitName }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.created?.modalidad).toBe("HORA");
  expect(
    Date.parse(state.created!.espacios[0].finReserva) -
      Date.parse(state.created!.espacios[0].inicioReserva),
  ).toBe(2 * 3600000);
});
test("error de cotización bloquea emisión y muestra el motivo", async ({
  page,
}) => {
  const state = await setup(page, { failQuote: true });
  const dialog = await open(page);
  await dialog.getByRole("radio", { name: "Por día", exact: true }).check();
  await expect(dialog.getByRole("alert")).toContainText(
    "tarifa diaria vigente",
  );
  await expect(dialog.getByRole("button", { name: submitName })).toBeDisabled();
  expect(state.created).toBeNull();
});
test("días fraccionarios, vacíos o cero no permiten emitir", async ({
  page,
}) => {
  const state = await setup(page);
  const dialog = await open(page);
  await dialog.getByRole("radio", { name: "Por día", exact: true }).check();
  for (const value of ["0", "1.5", ""]) {
    await dialog.getByLabel("Cantidad de días").fill(value);
    await expect(
      dialog.getByRole("button", { name: submitName }),
    ).toBeDisabled();
  }
  expect(state.created).toBeNull();
});
test("selector diario en móvil conserva el diseño y no desborda", async ({
  page,
}, info) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await open(page);
  await dialog.getByRole("radio", { name: "Por día", exact: true }).check();
  await dialog.getByLabel("Cantidad de días").fill("2");
  await expect(dialog.getByRole("button", { name: submitName })).toBeEnabled();
  expect(
    await dialog.evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: info.outputPath("daily-mobile.png"),
    fullPage: true,
  });
});

test('reserva futura diaria respeta ingreso de Bolivia y duración de 48 horas',async({page})=>{
 const state=await setup(page);const dialog=await open(page);
 await dialog.getByRole('radio',{name:'Por día',exact:true}).check();
 await dialog.getByLabel('Cantidad de días').fill('2');
 await dialog.getByLabel('Ingreso previsto').fill('2027-01-05T19:00');
 await expect(dialog.getByRole('button',{name:submitName})).toBeEnabled();
 await dialog.getByRole('button',{name:submitName}).click();await expect(dialog).toHaveCount(0);
 expect(state.created?.espacios[0].inicioReserva).toBe('2027-01-05T23:00:00.000Z');
 expect(state.created?.espacios[0].finReserva).toBe('2027-01-07T23:00:00.000Z');
});
test('fecha de ingreso pasada impide emitir reserva',async({page})=>{
 const state=await setup(page);const dialog=await open(page);
 await dialog.getByLabel('Ingreso previsto').fill('2020-01-01T10:00');
 await expect(dialog.getByRole('button',{name:submitName})).toBeDisabled();expect(state.created).toBeNull();
});
