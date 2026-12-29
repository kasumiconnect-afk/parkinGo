import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(root, "parkingo-api/package.json"));
const { parse } = require("dotenv");
const sourceFile = path.join(root, "parkingo-api/.env");
const source = existsSync(sourceFile) ? parse(readFileSync(sourceFile)) : {};
const privateRoot = path.join(import.meta.dirname, ".private");
const directory = process.argv[3]
  ? path.resolve(privateRoot, process.argv[3])
  : privateRoot;
if (directory !== privateRoot && !directory.startsWith(privateRoot + path.sep))
  throw Error("La configuración debe permanecer dentro de deploy/.private.");
mkdirSync(directory, { recursive: true, mode: 0o700 });
if (existsSync(path.join(directory, "compose.env")))
  throw Error("Ya existe configuración privada. No se sobrescribe.");
const url = new URL(process.argv[2] ?? "http://localhost:8088");
const local = url.hostname === "localhost";
if (
  (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
  url.username || url.password || url.pathname !== "/" || url.search || url.hash
)
  throw Error("Se requiere un origen HTTPS o HTTP en localhost.");
const origin = url.origin;
const adminEmail = process.env.BOOTSTRAP_SUPERADMIN_EMAIL?.trim() || (local ? "admin@example.test" : "");
const acmeEmail = process.env.ACME_EMAIL?.trim() || adminEmail;
const validEmail = /^[^\s@'"\\]+@[^\s@'"\\]+\.[^\s@'"\\]+$/;
if (!validEmail.test(adminEmail) || !validEmail.test(acmeEmail))
  throw Error("Configura BOOTSTRAP_SUPERADMIN_EMAIL y, si es diferente, ACME_EMAIL en el entorno privado.");
const password = randomBytes(32).toString("hex"),
  adminPassword = randomBytes(24).toString("base64url");
const write = (name, text) =>
  writeFileSync(path.join(directory, name), text, { mode: 0o600 });
const value = (text) => "'" + String(text).replace(/'/g, "'\\''") + "'";
const env = (object) =>
  Object.entries(object)
    .map(([key, v]) => key + "=" + value(v))
    .join("\n") + "\n";
write(
  "compose.env",
  env({
    COMPOSE_PROJECT_NAME: local ? "parkingo-preprod-check" : "parkingo-preprod",
    PUBLIC_ORIGIN: origin,
    SITE_HOST: local ? "http://localhost" : url.hostname,
    POSTGRES_PASSWORD: password,
    ACME_EMAIL: acmeEmail,
    HTTP_PORT: local ? "8088" : "80",
    HTTPS_PORT: local ? "8448" : "443",
    RELEASE_TAG: "pilot-20261220",
  }),
);
const api = { JWT_SECRET: randomBytes(48).toString("hex") };
for (const key of [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "PARKINGO_MAIL_FROM",
])
  if (source[key]) api[key] = source[key];
write("api.env", env(api));
write(
  "bootstrap.env",
  env({
    BOOTSTRAP_SUPERADMIN_EMAIL: adminEmail,
    BOOTSTRAP_SUPERADMIN_PASSWORD: adminPassword,
    BOOTSTRAP_SUPERADMIN_CI: "PREPROD-ADMIN",
  }),
);
write(
  "access.json",
  JSON.stringify(
    { url: origin, email: adminEmail, password: adminPassword },
    null,
    2,
  ) + "\n",
);
write("static-payment-qr.json", "{}\n");
console.log(
  "Configuración privada nueva preparada. No se ha copiado la base ni modificado el .env local.",
);
