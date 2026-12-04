import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const pageUrl = pathToFileURL(path.resolve('dist/index.html')).href;
const png = path.resolve('tests/fixtures/two-colors.png');

test('imagem + contorno + ícone exportam .3mf', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pageUrl);
  const exportBtn = page.getByRole('button', { name: 'Exportar .3mf (Bambu Studio)' });

  await page.getByLabel('Adicionar imagem (PNG/JPG/SVG)').setInputFiles(png);
  const imageItem = page.locator('.image-item');
  await expect(imageItem).toHaveCount(1);
  await expect(imageItem.getByLabel('Número de cores')).toBeVisible();
  await expect(imageItem.locator('.layer-row')).toHaveCount(3);

  await page.getByText('Contorno', { exact: true }).click();
  await expect(page.getByLabel('Margem (mm)')).toBeVisible();
  await expect(exportBtn).toBeEnabled({ timeout: 15_000 });
  const [d1] = await Promise.all([page.waitForEvent('download'), exportBtn.click()]);
  expect(fs.statSync(await d1.path()).size).toBeGreaterThan(1024);

  await page.getByRole('button', { name: 'Adicionar ícone' }).click();
  await page.getByLabel('Buscar ícone').fill('cora');
  await page.getByRole('button', { name: 'Coração', exact: true }).click();
  await expect(page.locator('.icon-item')).toHaveCount(1);
  await expect(exportBtn).toBeEnabled({ timeout: 15_000 });
  const [d2] = await Promise.all([page.waitForEvent('download'), exportBtn.click()]);
  expect(fs.statSync(await d2.path()).size).toBeGreaterThan(1024);

  expect(errors).toEqual([]);
});
