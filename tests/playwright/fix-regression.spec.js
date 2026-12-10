import { test, expect } from '@playwright/test';

const base = 'http://127.0.0.1:8010';

async function login(page, email) {
  await page.goto(`${base}/login`);
  await page.getByPlaceholder('email@fastlogem.co.id').fill(email);
  await page.locator('input[type="password"]').fill('password');
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL(/\/(admin|user)\//);
}

test('TC-KR-09 filter Operasional pada Data Karyawan', async ({ page }) => {
  await login(page, 'admin@fastlogem.co.id');
  await page.goto(`${base}/admin/employees`);
  await page.getByText('Budi Santoso').waitFor();
  const department = page.locator('select').first();
  await expect(department.locator('option', { hasText: 'Operasional' })).toHaveCount(1);
  await department.selectOption('Operasional');
  await expect(page.getByText('Budi Santoso')).toBeVisible();
  await expect(page.getByText('Nadia Putri')).not.toBeVisible();
});

test('TC-KH-07 filter Operasional pada Log Absensi', async ({ page }) => {
  await login(page, 'admin@fastlogem.co.id');
  await page.goto(`${base}/admin/attendance`);
  const department = page.getByText('Departemen', { exact: true }).locator('..').locator('select');
  await expect(department.locator('option', { hasText: 'Operasional' })).toHaveCount(1);
  await department.selectOption('Operasional');
  await expect(department).toHaveValue('Operasional');
});

test('TC-LE-05 menolak periode laporan terbalik', async ({ page }) => {
  await login(page, 'admin@fastlogem.co.id');
  await page.goto(`${base}/admin/reports`);
  await page.locator('input[type="date"]').nth(0).fill('2026-12-31');
  await page.locator('input[type="date"]').nth(1).fill('2026-12-01');
  await expect(page.getByRole('alert')).toHaveText('Tanggal mulai tidak boleh melewati tanggal selesai.');
  await expect(page.locator('input[type="date"]').nth(0)).toHaveAttribute('aria-invalid', 'true');
});

test('TC-KH-10 memberi pesan saat GPS dan kamera ditolak', async ({ page }) => {
  await login(page, 'user@fastlogem.co.id');
  await page.goto(`${base}/user/home`);
  await page.getByText('Absensi Luar', { exact: true }).last().click();
  await expect(page.getByText(/Akses GPS diperlukan untuk Absensi Luar/)).toBeVisible();

  let cameraMessage = '';
  page.once('dialog', async (dialog) => {
    cameraMessage = dialog.message();
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Buka Kamera' }).click();
  await expect.poll(() => cameraMessage).toContain('Tidak dapat mengakses kamera');
});
