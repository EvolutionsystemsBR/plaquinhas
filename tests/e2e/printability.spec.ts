import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const pageUrl = pathToFileURL(path.resolve('dist/index.html')).href;

test('detecta, sugere bico e aplica correção de geometria', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pageUrl);
  const panel = page.locator('#printability');

  await page.getByRole('textbox', { name: 'Texto', exact: true }).first().fill('Plaquinha');
  await page.locator('.text-item').first().getByLabel('Tamanho (mm)').fill('3');
  await page.getByLabel('Bico').selectOption('0.8');
  await expect(panel.getByText(/Traço fino/).first()).toBeVisible({ timeout: 15_000 });

  const nozzleSuggestion = panel.locator('.suggestion', { hasText: 'Trocar para bico' });
  await expect(nozzleSuggestion).toBeVisible({ timeout: 15_000 });
  await nozzleSuggestion.getByRole('button', { name: 'Aplicar' }).click();
  await expect(page.getByLabel('Bico')).not.toHaveValue('0.8');

  await page.getByLabel('Bico').selectOption('0.8');
  await expect(panel.getByText(/Traço fino/).first()).toBeVisible({ timeout: 15_000 });
  await panel.locator('.issue').first().getByRole('button', { name: 'Corrigir' }).click();
  const bar = page.locator('.fix-bar');
  await expect(bar).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exportar .3mf (Bambu Studio)' })).toBeDisabled();
  await bar.getByRole('button', { name: 'Antes' }).click();
  await bar.getByRole('button', { name: 'Depois' }).click();
  await bar.getByRole('button', { name: 'Aplicar' }).click();
  await expect(panel.getByText('Correções aplicadas: 1')).toBeVisible({ timeout: 15_000 });
  await panel.getByRole('button', { name: 'Desfazer correções' }).click();
  await expect(panel.getByText('Correções aplicadas: 1')).toHaveCount(0);

  expect(errors).toEqual([]);
});
