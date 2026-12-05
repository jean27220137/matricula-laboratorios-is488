import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://localhost:8787';

async function loginAsAdmin(page: import('@playwright/test').Page) {
  await page.goto(`${BASE}/login`);
  await page.fill('input[type="text"]', 'ADMIN001');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/admin`);
}

test.describe('Panel de Administrador', () => {
  test('admin ve el panel correctamente', async ({ page }) => {
    await loginAsAdmin(page);
    await expect(page.locator('h2')).toContainText('Gestión de Grupos');
    await expect(page.locator('table')).toHaveCount({ minimum: 1 });
  });

  test('acceso negado a estudiante en /admin', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.fill('input[type="text"]', '20201001');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.goto(`${BASE}/admin`);
    // Redirige al dashboard del estudiante
    await expect(page).toHaveURL(`${BASE}/`);
  });

  test('admin puede configurar ventana de matrícula', async ({ page }) => {
    await loginAsAdmin(page);

    const configBtn = page.locator('button:text("Configurar")').first();
    await configBtn.click();

    // Modal de configuración
    await expect(page.locator('text=Configurar Ventana')).toBeVisible();

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().slice(0, 16);

    await page.fill('input[type="datetime-local"]:first-of-type', dateStr);
    const closeDate = new Date(tomorrow);
    closeDate.setHours(closeDate.getHours() + 2);
    await page.fill('input[type="datetime-local"]:last-of-type', closeDate.toISOString().slice(0, 16));

    await page.locator('button:text("Guardar")').click();
    await expect(page.locator('text=configurada correctamente')).toBeVisible({ timeout: 5000 });
  });
});
