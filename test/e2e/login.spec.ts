import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://localhost:8787';

test.describe('Login', () => {
  test('muestra el formulario de login en la raíz', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await expect(page.locator('h1')).toContainText('Sistema de Matrícula');
    await expect(page.locator('input[type="text"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('rechaza credenciales incorrectas', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.fill('input[type="text"]', '99999999');
    await page.fill('input[type="password"]', 'wrongpassword');
    await page.click('button[type="submit"]');
    await expect(page.locator('text=incorrectos')).toBeVisible({ timeout: 5000 });
  });

  test('login exitoso como admin redirige a /admin', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.fill('input[type="text"]', 'ADMIN001');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(`${BASE}/admin`, { timeout: 10000 });
  });

  test('login exitoso como estudiante redirige a /', async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.fill('input[type="text"]', '20201001');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(`${BASE}/`, { timeout: 10000 });
  });

  test('ruta protegida redirige a /login sin token', async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(page).toHaveURL(`${BASE}/login`);
  });
});
