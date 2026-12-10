import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, Plus, Search, Download, CheckCircle2, AlertCircle, Edit3, Trash2, UserX, Loader2, RefreshCw, X } from 'lucide-react';
import ModalKaryawan from './Components/ModalKaryawan';
import api from '../../../lib/api';
import { useAuth } from '../../../Contexts/AuthContext';
import { showSuccess, showError, showConfirm } from '../../../lib/swal';

const Employees = () => {
    const { hasPermission } = useAuth();
    const canSyncCloud = hasPermission('employees.sync_cloud');
    const canExport = hasPermission('employees.export');
    const canCreate = hasPermission('employees.create');
    const canUpdate = hasPermission('employees.update');
    const canDelete = hasPermission('employees.delete');
    const canRowAction = canUpdate || canDelete;
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [syncingCloud, setSyncingCloud] = useState(false);
    const [notif, setNotif] = useState(null);
    const [searchParams, setSearchParams] = useSearchParams();

    const getInitialFilter = (key, fallback) => {
        const fromUrl = searchParams.get(key);
        if (fromUrl !== null && fromUrl !== '') return fromUrl;
        try {
            const saved = JSON.parse(sessionStorage.getItem('admin_employees_filters') || '{}');
            if (saved[key] !== undefined && saved[key] !== '') return saved[key];
        } catch (e) {}
        return fallback;
    };

    const [searchQuery, setSearchQuery] = useState(() => getInitialFilter('search', ''));
    const [deptFilter, setDeptFilter] = useState(() => getInitialFilter('dept', ''));
    const [syncFilter, setSyncFilter] = useState(() => getInitialFilter('sync', ''));

    useEffect(() => {
        const filters = {
            search: searchQuery,
            dept: deptFilter,
            sync: syncFilter,
        };
        try {
            sessionStorage.setItem('admin_employees_filters', JSON.stringify(filters));
        } catch (e) {}

        const params = new URLSearchParams();
        if (searchQuery) params.set('search', searchQuery);
        if (deptFilter) params.set('dept', deptFilter);
        if (syncFilter) params.set('sync', syncFilter);
        setSearchParams(params, { replace: true });
    }, [searchQuery, deptFilter, syncFilter, setSearchParams]);

    const [salaryGrades, setSalaryGrades] = useState([]);
    const [lateCategories, setLateCategories] = useState([]);

    const [modalConfig, setModalConfig] = useState({
        isOpen: false,
        data: null
    });

    const loadSalaryGrades = useCallback(async () => {
        try {
            const res = await api.get('/api/admin/master-payroll/golongan');
            setSalaryGrades(res.data.golongan || []);
        } catch (err) {
            console.error(err);
        }
    }, []);

    const loadLateCategories = useCallback(async () => {
        try {
            const res = await api.get('/api/admin/late-rules');
            setLateCategories(res.data.categories || []);
        } catch (err) {
            console.error(err);
        }
    }, []);

    const loadEmployees = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            const res = await api.get('/api/admin/employees');
            const list = (res.data.employees || []).map(emp => ({
                id: emp.id,
                nama: emp.nama,
                idFinger: emp.pin || '',
                dept: emp.dept || 'Umum',
                jabatan: emp.jabatan || '',
                salary_grade_id: emp.salary_grade_id || '',
                salaryGradeName: emp.salary_grade ? emp.salary_grade.nama : (emp.salaryGrade ? emp.salaryGrade.nama : '-'),
                late_category_id: emp.late_category_id || '',
                lateCategoryName: emp.late_category?.nama || (emp.lateCategory?.nama || null),
                is_exempt: Boolean(emp.is_exempt),
                syncStatus: emp.pin ? 'synced' : 'unsynced'
            }));
            setEmployees(list);
        } catch (err) {
            console.error(err);
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadEmployees();
        if (canCreate || canUpdate) {
            loadSalaryGrades();
            loadLateCategories();
        }
    }, [loadEmployees, loadSalaryGrades, loadLateCategories, canCreate, canUpdate]);

    useEffect(() => {
        if (notif) {
            const timer = setTimeout(() => setNotif(null), 5000);
            return () => clearTimeout(timer);
        }
    }, [notif]);

    const handleSyncCloud = async () => {
        let pollTimer = null;
        try {
            setSyncingCloud(true);
            pollTimer = setInterval(() => {
                loadEmployees(true);
            }, 1000);

            const res = await api.post('/api/admin/employees/sync-cloud');
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }

            if (res.data?.employees) {
                const list = res.data.employees.map(emp => ({
                    id: emp.id,
                    nama: emp.nama,
                    idFinger: emp.pin || '',
                    dept: emp.dept || 'Umum',
                    jabatan: emp.jabatan || '',
                    syncStatus: emp.pin ? 'synced' : 'unsynced'
                }));
                setEmployees(list);
            } else {
                await loadEmployees(true);
            }
            showSuccess(res.data?.message || 'Sinkronisasi data karyawan selesai.');
        } catch (err) {
            setNotif({
                type: 'error',
                message: err.response?.data?.message || 'Gagal menyinkronkan data karyawan dari cloud.',
            });
        } finally {
            if (pollTimer) clearInterval(pollTimer);
            setSyncingCloud(false);
        }
    };

    const getInitials = (name, pin) => {
        if (!name || typeof name !== 'string') return pin ? '#' + pin : '-';
        const parts = name.trim().split(/\s+/);
        if (parts.length === 0 || !parts[0]) return pin ? '#' + pin : '-';
        if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
    };

    const filteredEmployees = useMemo(() => {
        return employees.filter(emp => {
            const nameStr = emp.nama || '';
            const pinStr = emp.idFinger || '';
            const q = searchQuery.toLowerCase();

            const matchesSearch = nameStr.toLowerCase().includes(q) ||
                pinStr.includes(searchQuery);
            const matchesDept = deptFilter ? (emp.dept || '').toLowerCase() === deptFilter.toLowerCase() : true;
            const matchesSync = syncFilter ? emp.syncStatus === syncFilter : true;

            return matchesSearch && matchesDept && matchesSync;
        });
    }, [employees, searchQuery, deptFilter, syncFilter]);

    const stats = useMemo(() => {
        const total = employees.length;
        const synced = employees.filter(e => e.idFinger && e.syncStatus === 'synced').length;
        const unsynced = total - synced;
        return { total, synced, unsynced };
    }, [employees]);

    const handleOpenModal = (employee = null) => {
        setModalConfig({ isOpen: true, data: employee });
    };

    const handleCloseModal = () => {
        setModalConfig({ isOpen: false, data: null });
    };

    const handleSaveEmployee = async (formData) => {
        try {
            const payload = {
                nama: formData.nama,
                pin: formData.idFinger || null,
                dept: formData.dept || null,
                jabatan: formData.jabatan || null,
                salary_grade_id: formData.salary_grade_id || null,
                late_category_id: formData.late_category_id || null,
                is_exempt: Boolean(formData.is_exempt),
            };

            if (formData.id) {
                await api.put(`/api/admin/employees/${formData.id}`, payload);
            } else {
                await api.post('/api/admin/employees', payload);
            }
            handleCloseModal();
            loadEmployees();
            showSuccess(formData.id ? 'Data karyawan berhasil diperbarui.' : 'Data karyawan berhasil ditambahkan.');
        } catch (err) {
            setNotif({
                type: 'error',
                message: err.response?.data?.message || 'Gagal menyimpan data karyawan.',
            });
        }
    };

    const handleDeleteEmployee = async (id, nama) => {
        const confirmed = await showConfirm({
            title: 'Hapus Data Karyawan',
            text: `Apakah Anda yakin ingin menghapus data "${nama}"?`,
            confirmText: 'Ya, Hapus',
            confirmColor: '#e11d48'
        });

        if (confirmed) {
            try {
                await api.delete(`/api/admin/employees/${id}`);
                loadEmployees();
                showSuccess('Data karyawan berhasil dihapus.');
            } catch (err) {
                setNotif({
                    type: 'error',
                    message: err.response?.data?.message || 'Gagal menghapus data karyawan.',
                });
            }
        }
    };

    const handleExport = () => {
        if (filteredEmployees.length === 0) {
            alert('Tidak ada data untuk diekspor');
            return;
        }

        const headers = ['Nama Lengkap', 'ID Fingerprint', 'Departemen', 'Jabatan', 'Status Sinkronisasi'];
        const csvRows = [
            headers.join(','),
            ...filteredEmployees.map(emp => [
                `"${emp.nama}"`,
                `"${emp.idFinger || '-'}"`,
                `"${emp.dept}"`,
                `"${emp.jabatan}"`,
                `"${emp.syncStatus === 'synced' ? 'Tersinkron' : 'Belum Tersinkron'}"`
            ].join(','))
        ];

        const csvContent = 'sep=,\n' + csvRows.join('\n');
        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `Data_Karyawan_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-6">
            {notif && notif.type === 'error' && (
                <div className="p-4 rounded-xl flex items-center justify-between text-sm transition shadow-sm bg-rose-50 text-rose-800 border border-rose-200">
                    <div className="flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                        <span className="font-medium">{notif.message}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setNotif(null)}
                        className="p-1 hover:bg-black/5 rounded-lg transition"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Data Karyawan</h1>
                    <p className="text-sm text-slate-500">Kelola informasi pegawai dan pemetaan ID mesin fingerprint.</p>
                </div>
                <div className="flex items-center gap-3">
                    {canSyncCloud && (
                        <button
                            type="button"
                            disabled={syncingCloud}
                            onClick={handleSyncCloud}
                            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <RefreshCw className={`w-4 h-4 ${syncingCloud ? 'animate-spin' : ''}`} />
                            <span>{syncingCloud ? 'Menyinkronkan Karyawan...' : 'Sinkron Data Karyawan'}</span>
                        </button>
                    )}
                    {canExport && (
                        <button
                            onClick={handleExport}
                            className="flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition shadow-sm cursor-pointer"
                        >
                            <Download className="w-4 h-4" /> Ekspor Data
                        </button>
                    )}
                    {canCreate && (
                        <button
                            onClick={() => handleOpenModal()}
                            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition shadow-sm cursor-pointer"
                        >
                            <Plus className="w-4 h-4" /> Tambah Karyawan
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Karyawan</span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</div>
                    <span className="text-[11px] text-slate-500">Pegawai Terdaftar</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Terhubung Mesin</span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{stats.synced}</div>
                    <span className="text-[11px] text-emerald-600 font-medium">ID Fingerprint Mapping Valid</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm bg-rose-50/50">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-rose-600 uppercase tracking-wider">Belum Setting ID</span>
                        {stats.unsynced > 0 && <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>}
                    </div>
                    <div className="text-2xl font-bold text-rose-700 mt-1">{stats.unsynced}</div>
                    <span className="text-[11px] text-rose-600 font-medium">
                        {stats.unsynced > 0 ? 'Segera atur ID Sidik Jari!' : 'Semua ID tersinkronisasi'}
                    </span>
                </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama atau PIN..."
                        className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                </div>
                <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-slate-600"
                >
                    <option value="">Semua Departemen</option>
                    <option value="IT & Tech">IT & Tech</option>
                    <option value="Marketing">Marketing</option>
                    <option value="HRD & GA">HRD & GA</option>
                    <option value="Finance & Accounting">Finance & Accounting</option>
                    <option value="Operasional">Operasional</option>
                    <option value="Umum">Umum</option>
                </select>
                <select
                    value={syncFilter}
                    onChange={(e) => setSyncFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-slate-600"
                >
                    <option value="">Semua Status Sinkronisasi</option>
                    <option value="synced">Sudah Tersinkron</option>
                    <option value="unsynced">Belum Tersinkron</option>
                </select>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-slate-600">
                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                            <tr>
                                <th scope="col" className="px-6 py-3.5 font-semibold">Profil Pegawai</th>
                                <th scope="col" className="px-6 py-3.5 font-semibold">ID Fingerprint</th>
                                <th scope="col" className="px-6 py-3.5 font-semibold">Departemen</th>
                                <th scope="col" className="px-6 py-3.5 font-semibold">Jabatan</th>
                                <th scope="col" className="px-6 py-3.5 font-semibold">Golongan Gaji</th>
                                <th scope="col" className="px-6 py-3.5 font-semibold">Status Sinkronisasi</th>
                                {canRowAction && (
                                    <th scope="col" className="px-6 py-3.5 font-semibold text-center">Tindakan</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr>
                                    <td colSpan={canRowAction ? 7 : 6} className="py-16 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                                            <p className="text-sm font-medium text-slate-600">Memuat data karyawan...</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredEmployees.length > 0 ? (
                                filteredEmployees.map((emp) => (
                                    <tr key={emp.id} className="hover:bg-slate-50 transition">
                                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs">
                                                    {getInitials(emp.nama, emp.idFinger)}
                                                </div>
                                                <div>
                                                    <div className="font-semibold text-sm">
                                                        {emp.nama || (
                                                            syncingCloud ? (
                                                                <span className="text-amber-600 animate-pulse text-xs font-normal">Menyinkronkan data...</span>
                                                            ) : emp.idFinger ? (
                                                                <span className="text-slate-600 font-medium">Karyawan PIN #{emp.idFinger}</span>
                                                            ) : (
                                                                <span className="text-slate-400 italic font-normal">Belum ada nama</span>
                                                            )
                                                        )}
                                                    </div>
                                                    {emp.is_exempt && (
                                                        <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 text-[10px] font-semibold px-2 py-0.5 rounded border border-amber-200 mt-0.5">
                                                            Bebas Denda & Lembur
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 font-mono text-xs text-slate-800 whitespace-nowrap">
                                            {emp.idFinger ? (
                                                <span className="bg-slate-100 border border-slate-200 px-2.5 py-1 rounded font-bold">
                                                    {emp.idFinger}
                                                </span>
                                            ) : (
                                                <span className="text-rose-500 text-xs italic font-medium">Belum diset</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                                            {emp.dept || <span className="text-slate-300 italic">-</span>}
                                        </td>
                                        <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap">
                                            <div>{emp.jabatan || <span className="text-slate-300 italic">Belum diisi</span>}</div>
                                            {emp.lateCategoryName && (
                                                <span className="text-[10px] text-indigo-600 font-medium block mt-0.5">
                                                    Kat: {emp.lateCategoryName}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-xs font-semibold text-indigo-700 whitespace-nowrap">
                                            <span className="bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded">
                                                {emp.salaryGradeName || 'Staff'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {emp.syncStatus === 'synced' ? (
                                                <span className="bg-emerald-100 text-emerald-800 text-xs font-medium px-2.5 py-1 rounded-full border border-emerald-200 inline-flex items-center gap-1">
                                                    <CheckCircle2 className="w-3 h-3" /> Tersinkron
                                                </span>
                                            ) : (
                                                <span className="bg-rose-100 text-rose-800 text-xs font-medium px-2.5 py-1 rounded-full border border-rose-200 inline-flex items-center gap-1">
                                                    <AlertCircle className="w-3 h-3" /> Belum Tersinkron
                                                </span>
                                            )}
                                        </td>
                                        {canRowAction && (
                                            <td className="px-6 py-4 text-center whitespace-nowrap">
                                                <div className="flex items-center justify-center gap-2">
                                                    {canUpdate && (
                                                        <button
                                                            onClick={() => handleOpenModal(emp)}
                                                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                                                            title="Ubah Data"
                                                        >
                                                            <Edit3 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => handleDeleteEmployee(emp.id, emp.nama)}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                                            title="Hapus"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={canRowAction ? 7 : 6} className="py-16 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center">
                                                <UserX className="w-7 h-7 text-slate-300" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-slate-500">
                                                    {searchQuery || deptFilter || syncFilter ? 'Data tidak ditemukan' : 'Belum ada data karyawan'}
                                                </p>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    {searchQuery || deptFilter || syncFilter
                                                        ? 'Coba ubah filter atau kata kunci pencarian.'
                                                        : 'Klik "Tambah Karyawan" untuk menambahkan data baru.'}
                                                </p>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <ModalKaryawan
                isOpen={modalConfig.isOpen}
                onClose={handleCloseModal}
                onSave={handleSaveEmployee}
                data={modalConfig.data}
                salaryGrades={salaryGrades}
                lateCategories={lateCategories}
            />
        </div>
    );
};

export default Employees;
