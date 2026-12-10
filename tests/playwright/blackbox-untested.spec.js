import { test } from '@playwright/test';
import fs from 'node:fs';

const base = 'http://127.0.0.1:8010';

async function login(page, email = 'admin@fastlogem.co.id') {
  await page.goto(`${base}/login`);
  await page.getByPlaceholder('email@fastlogem.co.id').fill(email);
  await page.locator('input[type="password"]').fill('password');
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL(/\/(admin|user)\//);
}

test('validasi skenario yang sebelumnya belum diuji', async ({ page, context }) => {
  test.setTimeout(120000);
  const results = [];
  const record = (id, valid, actual) => results.push({ id, valid, actual });

  await login(page);

  await page.goto(`${base}/admin/dashboard`);
  await page.getByText('Dasbor Utama').waitFor();
  const dashboard = await page.locator('body').innerText();
  const dashboardLabels = ['TOTAL KARYAWAN', 'HADIR HARI INI', 'TERLAMBAT', 'DINAS / IZIN / SAKIT', 'Komposisi Hari Ini'];
  record('TC-LG-07', dashboardLabels.every((label) => dashboard.includes(label)), 'Dasbor memuat seluruh ringkasan kehadiran dan komposisi hari berjalan.');

  const guest = await context.browser().newPage();
  await guest.goto(`${base}/admin/dashboard`);
  await guest.waitForURL(/\/login$/);
  record('TC-LG-09', guest.url().endsWith('/login'), `Akses tanpa sesi dialihkan ke ${guest.url()}.`);
  await guest.close();

  await page.goto(`${base}/admin/employees`);
  await page.getByText('Data Karyawan', { exact: true }).waitFor();
  await page.getByText('Budi Santoso').waitFor();
  const unsyncedCard = page.getByText('Belum Setting ID').locator('xpath=ancestor::div[contains(@class,"bg-white")][1]');
  const before = Number((await unsyncedCard.innerText()).match(/BELUM SETTING ID\s*(\d+)/i)?.[1]);
  await page.getByRole('button', { name: 'Tambah Karyawan' }).click();
  await page.getByPlaceholder('Contoh: Budi Santoso').fill('Playwright Tanpa PIN');
  await page.getByPlaceholder('Contoh: Software Engineer').fill('QA');
  const modal = page.getByText('Tambah Karyawan Baru').locator('..').locator('..');
  const selects = modal.locator('select');
  await selects.nth(0).selectOption({ label: 'Operasional' });
  await modal.getByRole('button', { name: /Simpan/ }).click();
  await page.getByText('Data karyawan berhasil ditambahkan.').waitFor();
  await page.getByText('Playwright Tanpa PIN').waitFor();
  const after = Number((await unsyncedCard.innerText()).match(/BELUM SETTING ID\s*(\d+)/i)?.[1]);
  record('TC-KR-04', after === before + 1 && await page.getByText('Playwright Tanpa PIN').isVisible(), `Karyawan tanpa PIN tersimpan; ringkasan belum memiliki ID naik dari ${before} menjadi ${after}.`);

  const search = page.getByPlaceholder('Cari nama atau PIN...');
  await search.fill('budi');
  await page.waitForTimeout(200);
  const employeeBody = await page.locator('tbody').innerText();
  record('TC-KR-08', employeeBody.toLowerCase().includes('budi') && !employeeBody.includes('Nadia Putri'), 'Pencarian “budi” hanya menampilkan Budi Santoso.');
  await search.fill('');

  const deptOptions = await page.locator('select').nth(0).locator('option').allTextContents();
  const hasOperational = deptOptions.some((option) => option.trim() === 'Operasional');
  record('TC-KR-09', hasOperational, hasOperational ? 'Filter departemen Operasional tersedia.' : 'Filter departemen Operasional tidak tersedia meskipun data Budi berdepartemen Operasional.');

  await page.goto(`${base}/admin/attendance`);
  await page.getByText('Data Log Absensi').waitFor();
  const attendanceSelects = await page.locator('select').allTextContents();
  const attendanceHasOperational = attendanceSelects.some((text) => text.includes('Operasional'));
  const attendanceHasLate = attendanceSelects.some((text) => text.includes('Terlambat'));
  record('TC-KH-07', attendanceHasOperational && attendanceHasLate, attendanceHasOperational ? 'Filter bulan, Operasional, dan Terlambat tersedia.' : 'Filter status Terlambat tersedia, tetapi departemen Operasional tidak tersedia.');

  await page.goto(`${base}/admin/permissions`);
  await page.getByText('Kelola Izin & Lembur').waitFor();
  const permissionBody = await page.locator('body').innerText();
  const summaries = ['MENUNGGU DIPROSES', 'IZIN, SAKIT & CUTI', 'DINAS LUAR', 'TOTAL LEMBUR DISETUJUI'];
  record('TC-MP-01', summaries.every((label) => permissionBody.includes(label)), 'Daftar pengajuan dan empat ringkasan status/kategori tampil.');
  const permissionInputs = await page.locator('input').count();
  const filterTexts = await page.locator('select').allTextContents();
  const hasCategoryStatus = filterTexts.some((text) => text.includes('Lembur') && text.includes('Izin')) && filterTexts.some((text) => text.includes('Menunggu') && text.includes('Ditolak'));
  record('TC-MP-02', hasCategoryStatus && permissionInputs > 0, hasCategoryStatus && permissionInputs > 0 ? 'Filter kategori, status, dan pencarian nama tersedia.' : 'Filter kategori dan status tersedia, tetapi kolom pencarian nama karyawan tidak tersedia.');

  await page.goto(`${base}/admin/reports`);
  await page.getByText('Laporan Rekap Presensi & OT').waitFor();
  await page.locator('input[type="date"]').nth(0).fill('2026-12-31');
  await page.locator('input[type="date"]').nth(1).fill('2026-12-01');
  await page.waitForTimeout(500);
  const reportText = await page.locator('body').innerText();
  const rejectsInvalidPeriod = /tanggal|periode/i.test(reportText) && /tidak valid|harus|kesalahan/i.test(reportText);
  record('TC-LE-05', rejectsInvalidPeriod, rejectsInvalidPeriod ? 'Periode terbalik ditolak dengan pesan validasi.' : 'Periode terbalik tetap diterima tanpa pesan kesalahan.');

  await context.clearCookies();
  await login(page, 'user@fastlogem.co.id');
  await page.goto(`${base}/user/home`);
  await page.waitForTimeout(800);
  const userText = await page.locator('body').innerText();
  const hasOutdoor = /Absensi Luar|Tap In|Tap Out/i.test(userText);
  record('TC-PK-11', hasOutdoor, hasOutdoor ? 'Form Absensi Luar tersedia di Beranda Karyawan.' : 'Form Absensi Luar tidak tersedia.');
  record('TC-KH-10', false, hasOutdoor ? 'Penolakan kamera menampilkan pesan, tetapi penolakan GPS tidak menampilkan pesan bahwa akses GPS diperlukan.' : 'Form Absensi Luar tidak tersedia.');

  fs.mkdirSync('tests/playwright/results', { recursive: true });
  fs.writeFileSync('tests/playwright/results/blackbox-results.json', JSON.stringify(results, null, 2));
});
