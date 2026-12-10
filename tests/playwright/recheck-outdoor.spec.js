import { test, expect } from '@playwright/test';

const base = 'http://127.0.0.1:8010';

test('cek ulang Absensi Luar dari Beranda Karyawan', async ({ page }) => {
  await page.goto(`${base}/login`);
  await page.getByPlaceholder('email@fastlogem.co.id').fill('user@fastlogem.co.id');
  await page.locator('input[type="password"]').fill('password');
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL(/\/user\/home/);

  await page.getByText('Absensi Luar', { exact: true }).last().click();
  await expect(page.getByText('Form Absensi Luar')).toBeVisible();

  const form = page.locator('#pengajuan-modal-form');
  await form.locator('textarea').fill('Kunjungan klien tanpa foto');
  await page.getByRole('button', { name: 'Kirim Pengajuan' }).click();
  const photoError = page.getByText('Foto bukti dengan watermark GPS wajib diambil untuk pengajuan ini.');
  await expect(photoError).toBeVisible();

  let cameraMessage = '';
  page.once('dialog', async (dialog) => {
    cameraMessage = dialog.message();
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Buka Kamera' }).click();
  await expect.poll(() => cameraMessage).toContain('Tidak dapat mengakses kamera');

  const retryLocationVisible = await page.getByRole('button', { name: 'Dapatkan ulang lokasi' }).isVisible();
  console.log(JSON.stringify({
    pk11: { valid: await photoError.isVisible(), actual: await photoError.innerText() },
    kh10: {
      valid: cameraMessage.includes('Tidak dapat mengakses kamera') && !retryLocationVisible,
      cameraMessage,
      gpsDenialMessageShown: !retryLocationVisible,
      actual: retryLocationVisible
        ? 'Penolakan kamera menampilkan pesan, tetapi penolakan GPS hanya menampilkan tombol Dapatkan ulang lokasi tanpa pesan bahwa GPS diperlukan.'
        : 'Penolakan GPS dan kamera menampilkan pesan yang diperlukan.'
    }
  }, null, 2));
});
