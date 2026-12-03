import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const page_url = pathToFileURL(path.resolve('dist/index.html')).href;

test('exporta um .3mf a partir do HTML aberto via file://', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(page_url);

  await page.getByRole('textbox', { name: 'Texto', exact: true }).first().fill('TESTE\nSEGUNDA LINHA');
  await page.getByText('Direita', { exact: true }).first().click();
  await expect(page.getByRole('radio', { name: 'Direita' }).first()).toBeChecked();
  const exportBtn = page.getByRole('button', { name: 'Exportar .3mf (Bambu Studio)' });
  await expect(exportBtn).toBeEnabled({ timeout: 15_000 });

  const [download] = await Promise.all([page.waitForEvent('download'), exportBtn.click()]);
  expect(download.suggestedFilename()).toMatch(/^plaquinha-\d{4}-\d{2}-\d{2}\.3mf$/);
  const file = await download.path();
  expect(fs.statSync(file).size).toBeGreaterThan(1024);

  await page.getByText('Relevo', { exact: true }).click();
  const height = page.getByLabel('Altura sobre a placa (mm)', { exact: true }).first();
  await expect(height).toBeVisible();
  await expect(height).toHaveValue('1');
  await height.fill('2');
  await expect(exportBtn).toBeEnabled({ timeout: 15_000 });
  await height.fill('0');
  await expect(page.getByText('Altura sobre a placa precisa ser maior que zero.')).toBeVisible();
  await expect(exportBtn).toBeDisabled();
  await height.fill('1.5');

  await page.getByLabel('Largura (mm)', { exact: true }).fill('300');
  await expect(page.getByText('256 mm')).toBeVisible();
  await expect(exportBtn).toBeDisabled();
  expect(errors).toEqual([]);
});
