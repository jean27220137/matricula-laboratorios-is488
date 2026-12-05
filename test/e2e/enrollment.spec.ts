import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://localhost:8787';

async function loginAs(page: import('@playwright/test').Page, code: string, password = 'password123') {
  await page.goto(`${BASE}/login`);
  await page.fill('input[type="text"]', code);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/**`);
}

test.describe('Matrícula — flujo del estudiante', () => {
  test('estudiante ve el catálogo de cursos', async ({ page }) => {
    await loginAs(page, '20201001');
    await expect(page.locator('h2')).toContainText('Cursos Disponibles');
    await expect(page.locator('.card')).toHaveCount({ minimum: 1 });
  });

  test('botón deshabilitado cuando ventana está cerrada', async ({ page }) => {
    await loginAs(page, '20201001');
    // Buscar un grupo con ventana cerrada
    const closedBtn = page.locator('button:text("Ventana cerrada")').first();
    if (await closedBtn.count() > 0) {
      await expect(closedBtn).toBeDisabled();
    }
  });

  test('flujo completo: matricularse y ver en Mis Matrículas', async ({ page }) => {
    await loginAs(page, '20201001');

    // Buscar un botón de matrícula habilitado
    const enrollBtn = page.locator('button:text("Matricularme")').first();
    if (await enrollBtn.count() === 0) {
      test.skip(); // No hay ventana abierta en este momento
      return;
    }

    await enrollBtn.click();

    // Modal de confirmación
    await expect(page.locator('text=Confirmar Matrícula')).toBeVisible();
    await page.locator('button:text("Confirmar Matrícula")').click();

    // Toast de éxito
    await expect(page.locator('text=Matriculado exitosamente')).toBeVisible({ timeout: 10000 });

    // Ir a Mis Matrículas
    await page.click('button:text("Mis Matrículas")');
    await expect(page.locator('.card')).toHaveCount({ minimum: 1 });
  });
});
