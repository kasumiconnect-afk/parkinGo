import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const privateDir = new URL("./.private/server/", import.meta.url);
const access = JSON.parse(
  readFileSync(new URL("pilot-access.json", privateDir), "utf8"),
);
const parkId = "aeea7702-a16a-4c0a-889a-927479894526";

async function request(endpoint, { token, body, method, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  const send = () =>
    fetch(`${access.url}/api${endpoint}`, {
      method: method ?? (body ? "POST" : "GET"),
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  let response = await send();
  if (endpoint === "/auth/login" && response.status === 429) {
    await response.arrayBuffer();
    await wait(61_000);
    response = await send();
  }
  const data = await response.json();
  if (response.status !== expected) {
    throw new Error(
      `${method ?? (body ? "POST" : "GET")} ${endpoint}: HTTP ${response.status}, esperado ${expected}. ${expected === 201 ? String(data.message ?? "").slice(0, 140) : ""}`,
    );
  }
  return data;
}

async function login(key, role) {
  const { email, password } = access.accounts.find(
    (account) => account.key === key,
  );
  const { data } = await request("/auth/login", { body: { email, password } });
  assert.equal(data.user.role, role);
  assert(data.token);
  return data.token;
}

const [publicCatalog, terms] = await Promise.all([
  request("/public/estacionamientos"),
  request("/configuracion/terminos-condiciones"),
]);
const admin = await login("admin", "PARKING_ADMIN");
const operator = await login("operador", "PARKING_OPERATOR");
const firstDriver = await login("conductor1", "DRIVER");
const secondDriver = await login("conductor2", "DRIVER");
assert(publicCatalog.some(({ id }) => id === parkId));
const catalog = await request("/estacionamientos/catalogo", {
  token: firstDriver,
});
const park = catalog.find(({ id }) => id === parkId);
assert(park);
assert.equal(park.horarios.length, 7);
assert.deepEqual(
  park.tarifas.map(({ modalidad, monto }) => [modalidad, monto]).sort(),
  [
    ["DIA", 30],
    ["HORA", 5],
  ],
);
assert(terms.some(({ title }) => title === "Privacidad en el piloto"));
assert.equal(park.espacios.length, 4);
const slot = park.espacios.find(
  ({ codigoEspacio }) => codigoEspacio === "A-01",
);
const drawing = await request(
  `/estacionamientos/${parkId}/niveles/${slot.nivelId}/croquis`,
  { token: firstDriver },
);
assert.equal(drawing.contenido.nodos.length, 4);
for (const token of [admin, operator])
  await request(`/reservas/estacionamiento/${parkId}`, { token });

const now = Date.now();
const hour = 3600000;
const quote = (token, modalidad, duracionHoras) =>
  request("/reservas/cotizar", {
    token,
    body: {
      estacionamientoId: parkId,
      modalidad,
      espacios: [
        {
          espacioId: slot.id,
          duracionHoras,
          inicioReserva: new Date(now + hour).toISOString(),
        },
      ],
    },
  });
assert.equal((await quote(firstDriver, "HORA", 2)).totalGeneral, 10);
assert.equal((await quote(secondDriver, "DIA", 48)).totalGeneral, 60);

const makeBooking = (token, body, expected = 201) =>
  request("/reservas", { token, body, expected });
const bookingBody = {
  estacionamientoId: parkId,
  modalidad: "HORA",
  metodoPago: "EFECTIVO",
  espacios: [
    {
      espacioId: slot.id,
      inicioReserva: new Date(now).toISOString(),
      finReserva: new Date(now + 2 * hour).toISOString(),
    },
  ],
};
const checks = [
  "Catálogo, croquis, términos y privacidad",
  "Acceso y permisos de cuatro cuentas",
  "Cotizaciones por hora y día",
];
const boletas = [];

if (process.argv.includes("--reservas")) {
  const cash = await makeBooking(firstDriver, bookingBody);
  assert.equal(cash.estado, "PENDIENTE_PAGO");
  await makeBooking(secondDriver, bookingBody, 409);
  const move = (tipoMovimiento) =>
    request("/reservas/movimiento", {
      token: operator,
      body: {
        reservaId: cash.id,
        tipoMovimiento,
        notas: "Validación técnica del parqueo de demostración",
      },
    });
  const confirmed = await request(`/reservas/${cash.id}/confirmar-pago`, {
    token: operator,
    method: "PATCH",
    body: { metodoPago: "EFECTIVO", montoEntregado: 10 },
  });
  assert.equal(confirmed.estado, "CONFIRMADA");
  assert.equal((await move("ENTRADA")).estado, "EN_CURSO");
  assert.equal((await move("SALIDA")).estado, "COMPLETADA");
  boletas.push({
    codigo: cash.codigoReserva,
    estado: "COMPLETADA",
    metodo: "EFECTIVO",
  });
  checks.push(
    "Reserva por hora, conflicto de plaza, efectivo, entrada y salida",
  );

  const dailySlot = park.espacios.find(
    ({ codigoEspacio }) => codigoEspacio === "A-02",
  );
  const daily = await makeBooking(secondDriver, {
    estacionamientoId: parkId,
    modalidad: "DIA",
    metodoPago: "EFECTIVO",
    espacios: [
      {
        espacioId: dailySlot.id,
        inicioReserva: new Date(now + hour).toISOString(),
        finReserva: new Date(now + 25 * hour).toISOString(),
      },
    ],
  });
  assert.equal(daily.total, 30);
  const cancelled = await request(`/reservas/${daily.id}/cancelar`, {
    token: secondDriver,
    method: "PATCH",
  });
  assert.equal(cancelled.estado, "CANCELADA");
  boletas.push({
    codigo: daily.codigoReserva,
    estado: "CANCELADA",
    metodo: "EFECTIVO",
  });
  checks.push("Reserva diaria, cancelación y liberación");
}

if (process.argv.includes("--qr")) {
  const qrSlot = park.espacios.find(
    ({ codigoEspacio }) => codigoEspacio === "A-03",
  );
  const qrBooking = await makeBooking(secondDriver, {
    estacionamientoId: parkId,
    modalidad: "DIA",
    metodoPago: "QR",
    espacios: [
      {
        espacioId: qrSlot.id,
        inicioReserva: new Date(now).toISOString(),
        finReserva: new Date(now + 24 * hour).toISOString(),
      },
    ],
  });
  assert.equal(qrBooking.total, 30);
  const payment = await request(`/reservas/${qrBooking.id}/iniciar-pago`, {
    token: secondDriver,
    body: { metodoPago: "QR" },
  });
  assert.equal(payment.confirmacionManual, true);
  assert.match(payment.qrData.banco, /NO HAGAS TRANSFERENCIAS/);
  assert.equal(
    payment.qrData.imagenUrl,
    "/uploads/payment_qr/parkingo-piloto.png",
  );
  const image = await fetch(access.url + payment.qrData.imagenUrl, {
    signal: AbortSignal.timeout(12000),
  });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/png");
  await image.arrayBuffer();
  const confirmed = await request(`/reservas/${qrBooking.id}/confirmar-pago`, {
    token: operator,
    method: "PATCH",
    body: {
      metodoPago: "QR",
      confirmadoManualmente: true,
      referenciaExterna: "SIMULACION-PILOTO",
    },
  });
  assert.equal(confirmed.estado, "CONFIRMADA");
  for (const tipoMovimiento of ["ENTRADA", "SALIDA"]) {
    const moved = await request("/reservas/movimiento", {
      token: operator,
      body: {
        reservaId: qrBooking.id,
        tipoMovimiento,
        notas: "Pago QR simulado. Sin transferencia.",
      },
    });
    assert.equal(
      moved.estado,
      tipoMovimiento === "ENTRADA" ? "EN_CURSO" : "COMPLETADA",
    );
  }
  boletas.push({
    codigo: qrBooking.codigoReserva,
    estado: "COMPLETADA",
    metodo: "QR de demostración",
  });
  checks.push(
    "Reserva diaria con QR de ensayo, confirmación manual, entrada y salida",
  );
}

const reportFile = new URL("pilot-verification.json", privateDir);
const prior = existsSync(reportFile)
  ? JSON.parse(readFileSync(reportFile, "utf8"))
  : {};
const report = {
  fechaUTC: new Date().toISOString(),
  origin: access.url,
  checks: [...new Set([...(prior.checks ?? []), ...checks])],
  boletas: [...(prior.boletas ?? []), ...boletas],
};
writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
