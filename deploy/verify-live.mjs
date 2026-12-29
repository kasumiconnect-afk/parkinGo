import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const access = JSON.parse(
  fs.readFileSync(
    path.join(import.meta.dirname, ".private/server/access.json"),
    "utf8",
  ),
);
const origin = access.url;
const checks = [];
const request = (pathname, options = {}) =>
  fetch(origin + pathname, { signal: AbortSignal.timeout(15000), ...options });
const redirect = await fetch(origin.replace("https:", "http:"), {
  redirect: "manual",
  signal: AbortSignal.timeout(15000),
});
assert(
  [301, 302, 307, 308].includes(redirect.status),
  "HTTP debe redirigir a HTTPS",
);
assert(
  redirect.headers.get("location")?.startsWith(origin),
  "Destino de redirección incorrecto",
);
checks.push("HTTP redirige a HTTPS");

assert.equal(await (await request("/healthz")).text(), "ok");
const home = await request("/");
assert.equal(home.status, 200);
const html = await home.text();
assert(html.includes('id="root"'), "Falta el frontend");
const script = html.match(/src="([^\"]+\.js)"/)?.[1];
assert(script?.startsWith("/assets/"), "Falta el recurso principal");
assert.equal((await request(script)).status, 200);
assert.equal((await request("/auth?mode=login")).status, 200);
checks.push(
  "Portada, recursos y ruta de acceso disponibles con certificado válido",
);

const catalog = await request("/api/public/estacionamientos");
assert.equal(catalog.status, 200);
assert(Array.isArray(await catalog.json()), "Catálogo inválido");
assert.equal((await request("/api/docs")).status, 404);
assert.equal(
  (await request("/uploads/verification_documents/test.pdf?token=invalid"))
    .status,
  401,
);
assert.equal((await request("/api/usuarios")).status, 401);
checks.push("API pública disponible y rutas privadas protegidas");

const allowed = await request("/api/public/estacionamientos", {
  headers: { Origin: origin },
});
assert.equal(allowed.headers.get("access-control-allow-origin"), origin);
const denied = await request("/api/public/estacionamientos", {
  headers: { Origin: "https://untrusted.example" },
});
assert.notEqual(
  denied.headers.get("access-control-allow-origin"),
  "https://untrusted.example",
);
checks.push("CORS limitado al dominio configurado");

const login = await request("/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: access.email, password: access.password }),
});
assert.equal(login.status, 200, "Falló el acceso inicial");
const data = (await login.json()).data;
assert(data?.token, "Falta sesión");
assert.equal(data.user?.role, "SUPER_ADMIN");
assert.equal(
  (
    await request("/api/usuarios", {
      headers: { Authorization: "Bearer " + data.token },
    })
  ).status,
  200,
);
checks.push("Superadministrador autenticado y autorizado");

const socket = await request("/socket.io/?EIO=4&transport=polling");
assert.equal(socket.status, 200);
assert(
  (await socket.text()).startsWith("0{"),
  "No se pudo iniciar el transporte de tiempo real",
);
checks.push("Conexión inicial de Socket.IO disponible");

const report = { origin, verifiedAt: new Date().toISOString(), checks };
fs.writeFileSync(
  path.join(import.meta.dirname, ".private/live-verification.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report));
