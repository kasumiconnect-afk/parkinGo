import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const directory = path.join(root, "deploy/.private");
fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
const files = [
  ".dockerignore",
  "deploy/api.Dockerfile",
  "deploy/web.Dockerfile",
  "deploy/Caddyfile",
  "deploy/compose.yaml",
  "deploy/backup.sh",
  "deploy/README.md",
  "deploy/.gitattributes",
  "deploy/bootstrap-server.sh",
  "deploy/seed-pilot.mjs",
  "parkingo-api/package.json",
  "parkingo-api/package-lock.json",
  "parkingo-api/prisma",
  "parkingo-api/prisma7.config.ts",
  "parkingo-api/src",
  "parkingo-api/tsconfig.json",
  "parkingo-api/tsconfig.build.json",
  "parkingo-api/nest-cli.json",
  "parking-go-front",
];
const excluded = [
  "node_modules",
  "dist",
  ".git",
  ".agents",
  ".codex",
  ".aws",
  ".npm-cache",
  ".tmp",
  ".temp",
  ".env",
  ".env.*",
  "uploads",
  "test-results",
  "playwright-report",
  "coverage",
  "*.log",
];
const archive = path.join(directory, "parkingo-release-20261220.tar.gz");
execFileSync(
  "tar",
  ["-czf", archive, ...excluded.map((p) => "--exclude=" + p), ...files],
  { cwd: root, stdio: "pipe" },
);
const entries = execFileSync("tar", ["-tzf", archive], {
  encoding: "utf8",
  maxBuffer: 20 * 1024 * 1024,
})
  .trim()
  .split(/\r?\n/);
if (
  entries.some((p) =>
    /(^|\/)(\.env(?:\..*)?|node_modules|\.git|\.private|uploads|\.tmp|\.temp)(\/|$)/.test(
      p,
    ),
  )
) {
  throw Error("El paquete contiene rutas privadas. No se puede publicar.");
}
const hash = (buffer) => createHash("sha256").update(buffer).digest("hex");
const manifest = {
  release: "pilot-20261220",
  sha256: hash(fs.readFileSync(archive)),
  bytes: fs.statSync(archive).size,
  branch: execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(),
  schemaSha256: hash(
    fs.readFileSync(path.join(root, "parkingo-api/prisma/schema.prisma")),
  ),
};
fs.writeFileSync(
  path.join(directory, "release-manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(JSON.stringify(manifest));
