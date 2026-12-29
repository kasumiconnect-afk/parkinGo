// Run inside the ParkinGo API container with the private JSON payload on stdin.
// This creates demo records and never resets accounts.
import { createInterface } from "node:readline";
import { writeFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcrypt";
import QRCode from "qrcode";

const parkId = "aeea7702-a16a-4c0a-889a-927479894526";
const demoNit = "PARKINGO-PILOTO-01";
const days = [
  "LUNES",
  "MARTES",
  "MIERCOLES",
  "JUEVES",
  "VIERNES",
  "SABADO",
  "DOMINGO",
];
const identities = [
  {
    key: "admin",
    firstName: "Administrador",
    lastName: "Demo",
    role: "PARKING_ADMIN",
  },
  {
    key: "operador",
    firstName: "Operador",
    lastName: "Demo",
    role: "PARKING_OPERATOR",
  },
  {
    key: "conductor1",
    firstName: "Conductor",
    lastName: "Demo Uno",
    role: "DRIVER",
  },
  {
    key: "conductor2",
    firstName: "Conductor",
    lastName: "Demo Dos",
    role: "DRIVER",
  },
];
const policy = [
  {
    title: "Uso del piloto de ParkinGo",
    content:
      "Este sitio es un entorno de pruebas. El parqueo de demostración representa una ubicación ficticia. Las reservas y montos del piloto sirven para ensayar el recorrido. No viajes a la dirección de prueba ni hagas pagos reales.",
  },
  {
    title: "Reservas y pagos de prueba",
    content:
      "El parqueo de demostración permite reservar por hora o por día. Una reserva diaria cubre 24 horas desde la hora de ingreso prevista. El operador registra el pago simulado y controla la entrada y la salida. Comunica el código de la boleta al operador de prueba.",
  },
  {
    title: "Privacidad en el piloto",
    content:
      "Usa las cuentas de prueba asignadas. Si vas a verificar el envío de correos, utiliza una dirección que controles. Evita subir documentos de identidad, comprobantes bancarios y otros datos reales. Para consultas sobre datos del piloto, utiliza el contacto publicado en el sitio.",
  },
];

async function configure(db, hashes, emailDomain) {
  await db.$transaction(
    async (tx) => {
      const existing = await tx.estacionamiento.findUnique({
        where: { id: parkId },
        include: { tenant: true },
      });
      if (existing) {
        if (existing.tenant.nit !== demoNit)
          throw new Error(
            "El identificador de demostración pertenece a otro parqueo.",
          );
        return;
      }
      if (
        (await tx.estacionamiento.count()) ||
        (await tx.reservacion.count()) ||
        (await tx.terminoCondicion.count())
      ) {
        throw new Error(
          "El piloto inicial requiere un catálogo, historial y textos vacíos.",
        );
      }
      const roles = new Map(
        (await tx.role.findMany()).map((role) => [role.name, role.id]),
      );
      const userData = (identity) => {
        const roleId = roles.get(identity.role);
        if (!roleId) throw new Error(`Falta el rol ${identity.role}.`);
        return {
          firstName: identity.firstName,
          lastName: identity.lastName,
          email: `${identity.key}@${emailDomain}`,
          ci: `PILOTO-${identity.key.toUpperCase()}`,
          password: hashes[identity.key],
          roleId,
          isVerified: true,
          status: "ACTIVE",
        };
      };
      const [admin, operator, driver1, driver2] = identities;
      const owner = await tx.user.create({ data: userData(admin) });
      const location = {
        direccion: "Ubicación ficticia de prueba · Santa Cruz de la Sierra",
        latitud: -17.7834,
        longitud: -63.1821,
      };
      const tenant = await tx.tenant.create({
        data: {
          ...location,
          ciudad: "Santa Cruz de la Sierra",
          nit: demoNit,
          nombre: "ParkinGo Demo",
          razonSocial: "ParkinGo Demo",
          usuarioId: owner.id,
        },
      });
      await tx.estacionamiento.create({
        data: {
          ...location,
          id: parkId,
          nombre: "ParkinGo Demo · Solo pruebas",
          tenantId: tenant.id,
          estado: "APROBADO",
          fechaAprobacion: new Date(),
        },
      });
      for (const dia of days) {
        const horario = await tx.horario.create({
          data: {
            dia,
            horaInicio: "00:00",
            horaCierre: "23:59",
            tenantId: tenant.id,
          },
        });
        await tx.estacionamientoHorario.create({
          data: { estacionamientoId: parkId, horarioId: horario.id },
        });
      }
      await tx.tarifa.createMany({
        data: [
          {
            estacionamientoId: parkId,
            modalidad: "HORA",
            monto: 5,
            descripcion: "Tarifa de prueba por hora",
          },
          {
            estacionamientoId: parkId,
            modalidad: "DIA",
            monto: 30,
            descripcion: "Tarifa de prueba por 24 horas",
          },
        ],
      });
      const level = await tx.nivel.create({
        data: { estacionamientoId: parkId, codigo: "PB" },
      });
      const slots = await tx.espacio.createManyAndReturn({
        data: ["A-01", "A-02", "A-03", "A-04"].map((codigoEspacio) => ({
          nivelId: level.id,
          codigoEspacio,
        })),
      });
      const nodes = slots
        .sort((a, b) => a.codigoEspacio.localeCompare(b.codigoEspacio))
        .map((space, index) => ({
          id: space.id,
          tipo: "ESPACIO",
          espacioId: space.id,
          codigoEspacio: space.codigoEspacio,
          x: 65 + 110 * index,
          y: 55,
          width: 65,
          height: 125,
          rotation: 0,
          tipoVehiculo: space.tipo,
          estado: space.estado,
        }));
      const canvas = { anchoLienzo: 580, altoLienzo: 330 };
      await tx.croquis.create({
        data: {
          ...canvas,
          nivelId: level.id,
          contenido: { ...canvas, nodos: nodes },
        },
      });
      await tx.user.create({
        data: {
          ...userData(operator),
          estacionamientoId: parkId,
          createdById: owner.id,
        },
      });
      for (const [index, identity] of [driver1, driver2].entries()) {
        const driver = await tx.user.create({ data: userData(identity) });
        await tx.vehiculo.create({
          data: {
            propietarioId: driver.id,
            placa: `DEMO00${index + 1}`,
            modelo: "Sedán de prueba",
            color: index === 0 ? "Blanco" : "Azul",
            esPredeterminado: true,
          },
        });
      }
      await tx.terminoCondicion.createMany({
        data: policy.map((item, index) => ({
          ...item,
          order: index + 1,
          version: "piloto-1.0",
        })),
      });
    },
    { isolationLevel: "Serializable", timeout: 20000 },
  );
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const { value } = await input[Symbol.asyncIterator]().next();
input.close();
const payload = JSON.parse(value ?? "{}");
const emailDomain = payload.emailDomain ?? "parkingo.example.test";
if (!/^(?:[a-z0-9-]+\.)+(?:test|example)$/.test(emailDomain)) {
  throw Error("Usa un dominio reservado para las cuentas de prueba.");
}
if (payload.mode !== "preproduction" || !process.env.DATABASE_URL)
  throw new Error(
    "Falta confirmar el entorno de pruebas en la configuración privada.",
  );
const hashes = Object.fromEntries(
  await Promise.all(
    identities.map(async ({ key }) => {
      const password = payload.passwords?.[key];
      if (
        typeof password !== "string" ||
        !/^[A-Za-z0-9_-]{32,64}$/.test(password)
      )
        throw new Error(`Falta una contraseña aleatoria para ${key}.`);
      return [key, await bcrypt.hash(password, 12)];
    }),
  ),
);
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
try {
  await configure(db, hashes, emailDomain);
  const qr = await QRCode.toBuffer(
    "ParkinGo: QR DE DEMOSTRACION. NO REALIZAR TRANSFERENCIAS.",
    { width: 512, margin: 4 },
  );
  await writeFile("uploads/payment_qr/parkingo-piloto.png", qr, {
    mode: 0o644,
  });
  console.log(`Piloto listo. Parqueo: ${parkId}.`);
} catch (error) {
  // Prevent database errors from printing parameters, even password hashes.
  if (error instanceof Error && error.constructor === Error)
    console.error(error.message);
  else
    console.error(
      `No se pudo configurar el piloto: ${error?.code ?? "error de base de datos"}.`,
    );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
