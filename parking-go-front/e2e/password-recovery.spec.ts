import { test, expect, type Page } from "@playwright/test";

test.use({ channel: "chrome" });
const token = "test-reset-token-used-only-in-browser-tests";
const generic =
  "Si el correo corresponde a una cuenta activa y verificada, recibirás un enlace para cambiar tu contraseña. Revisa también la carpeta de spam.";
async function mockApi(
  page: Page,
  options: { reject?: boolean; rate?: boolean; network?: boolean } = {},
) {
  const requests: { path: string; body: unknown }[] = [];
  await page.route("http://localhost:3001/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      path === "/api/auth/forgot-password" ||
      path === "/api/auth/reset-password"
    ) {
      requests.push({ path, body: route.request().postDataJSON() });
      if (options.network) return route.abort("failed");
      if (options.rate)
        return route.fulfill({
          status: 429,
          json: { message: "Demasiadas solicitudes. Intenta más tarde." },
        });
      if (options.reject)
        return route.fulfill({
          status: 400,
          json: {
            message:
              "El enlace es inválido, venció o ya fue utilizado. Solicita uno nuevo.",
          },
        });
      return route.fulfill({
        json: {
          success: true,
          message: path.endsWith("forgot-password")
            ? generic
            : "Tu contraseña fue actualizada.",
        },
      });
    }
    return route.fulfill({ json: [] });
  });
  return requests;
}
async function openReset(page: Page) {
  await page.goto(`/auth?mode=reset-password#token=${token}`);
  await expect(
    page.getByLabel("Nueva contraseña", { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(
    "http://localhost:5173/auth?mode=reset-password",
  );
}
async function fillPasswords(
  page: Page,
  first = "NewPassword123!",
  second = first,
) {
  await page.getByLabel("Nueva contraseña", { exact: true }).fill(first);
  await page
    .getByLabel("Repetir nueva contraseña", { exact: true })
    .fill(second);
  await page
    .getByRole("button", { name: "Guardar nueva contraseña", exact: true })
    .click();
}

test("login ofrece recuperación y conserva parqueo seleccionado al volver", async ({
  page,
}) => {
  await mockApi(page);
  const id = "11111111-2222-4333-8444-555555555555";
  await page.goto(`/auth?mode=login&parkingId=${id}`);
  await page.getByRole("link", { name: "Olvidé mi contraseña" }).click();
  await expect(
    page.getByRole("heading", { name: "Recuperar contraseña" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Volver a iniciar sesión" }).click();
  await expect(page).toHaveURL(
    `http://localhost:5173/auth?mode=login&parkingId=${id}`,
  );
});
test("solicitud normaliza correo, muestra mensaje genérico y evita doble envío inmediato", async ({
  page,
}) => {
  const requests = await mockApi(page);
  await page.goto("/auth?mode=forgot-password");
  await page
    .getByLabel("Correo electrónico", { exact: true })
    .fill("DRIVER@example.com");
  await page
    .getByRole("button", { name: "Enviar enlace de recuperación" })
    .click();
  await expect(page.getByRole("status")).toHaveText(generic);
  expect(requests).toEqual([
    {
      path: "/api/auth/forgot-password",
      body: { email: "driver@example.com" },
    },
  ]);
  await expect(
    page.getByRole("button", { name: "Enviar enlace de recuperación" }),
  ).toBeDisabled();
});
for (const options of [{ rate: true }, { network: true }]) {
  test(`fallo de solicitud no simula envío: ${JSON.stringify(options)}`, async ({
    page,
  }) => {
    await mockApi(page, options);
    await page.goto("/auth?mode=forgot-password");
    await page
      .getByLabel("Correo electrónico", { exact: true })
      .fill("driver@example.com");
    await page
      .getByRole("button", { name: "Enviar enlace de recuperación" })
      .click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
  });
}
test("enlace incompleto no permite enviar contraseña", async ({ page }) => {
  const requests = await mockApi(page);
  await page.goto("/auth?mode=reset-password");
  await expect(page.getByRole("alert")).toContainText("incompleto");
  await expect(
    page.getByRole("button", { name: "Guardar nueva contraseña" }),
  ).toHaveCount(0);
  expect(requests).toHaveLength(0);
});
test("cambio correcto consume token de memoria, limpia formulario y no inicia sesión", async ({
  page,
}) => {
  const requests = await mockApi(page);
  await openReset(page);
  await fillPasswords(page);
  await expect(page.getByRole("status")).toContainText(
    "Tu contraseña fue actualizada",
  );
  expect(requests).toEqual([
    {
      path: "/api/auth/reset-password",
      body: { token, password: "NewPassword123!" },
    },
  ]);
  expect(
    await page.evaluate(() => localStorage.getItem("parkingo_token")),
  ).toBeNull();
  await expect(
    page.getByLabel("Nueva contraseña", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Volver a iniciar sesión" }).click();
  await expect(page).toHaveURL(/mode=login/);
});
test("contraseñas distintas no llegan al backend", async ({ page }) => {
  const requests = await mockApi(page);
  await openReset(page);
  await fillPasswords(page, "NewPassword123!", "DifferentPassword123!");
  await expect(page.getByRole("alert")).toHaveText(
    "Las contraseñas no coinciden.",
  );
  expect(requests).toHaveLength(0);
});
test("enlace vencido o usado muestra error y ofrece solicitar otro", async ({
  page,
}) => {
  await mockApi(page, { reject: true });
  await openReset(page);
  await fillPasswords(page);
  await expect(page.getByRole("alert")).toContainText(
    "inválido, venció o ya fue utilizado",
  );
  await page.getByRole("link", { name: "Solicitar nuevo enlace" }).click();
  await expect(
    page.getByLabel("Correo electrónico", { exact: true }),
  ).toBeVisible();
});
test("recuperación en móvil conserva diseño sin desbordar", async ({
  page,
}, testInfo) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auth?mode=forgot-password");
  await expect(
    page.getByLabel("Correo electrónico", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: testInfo.outputPath("password-recovery-mobile.png"),
    fullPage: true,
  });
});
