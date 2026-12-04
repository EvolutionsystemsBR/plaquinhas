import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';

const page_url = pathToFileURL(path.resolve('dist/index.html')).href;

test('salva e reabre projeto; exporta para OrcaSlicer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Sem seletor nativo de arquivo: o app cai no download.
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(page_url);

  const text = page.getByRole('textbox', { name: 'Texto', exact: true }).first();
  await text.fill('SALVO');
  await page.getByText('Relevo', { exact: true }).click();
  await page.getByLabel('Largura (mm)', { exact: true }).fill('90');

  const [saved] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Salvar projeto' }).click()]);
  expect(saved.suggestedFilename()).toMatch(/^plaquinha-\d{4}-\d{2}-\d{2}\.plaquinha\.json$/);
  const savedPath = await saved.path();

  await page.reload();
  await expect(text).toHaveValue('PLAQUINHA');

  // Arquivo estranho: mensagem e nada muda.
  await page.locator('#open-project').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByText('Este arquivo não é um projeto de plaquinha')).toBeVisible();
  await expect(text).toHaveValue('PLAQUINHA');

  await page.locator('#open-project').setInputFiles(savedPath);
  await expect(text).toHaveValue('SALVO');
  await expect(page.getByLabel('Largura (mm)', { exact: true })).toHaveValue('90');
  await expect(page.getByRole('radio', { name: 'Relevo' })).toBeChecked();

  await page.getByText('OrcaSlicer', { exact: true }).click();
  const exportBtn = page.getByRole('button', { name: 'Exportar .3mf (OrcaSlicer)' });
  await expect(exportBtn).toBeEnabled({ timeout: 15_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), exportBtn.click()]);
  expect(dl.suggestedFilename()).toMatch(/^plaquinha-\d{4}-\d{2}-\d{2}\.3mf$/);
  const files = unzipSync(new Uint8Array(fs.readFileSync(await dl.path())));
  expect(strFromU8(files['3D/3dmodel.model'])).toContain('<metadata name="Application">OrcaSlicer-');

  // A escolha do slicer fica lembrada.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Exportar .3mf (OrcaSlicer)' })).toBeVisible();
  expect(errors).toEqual([]);
});
