import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  ScanFace,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  addStudent,
  deleteStudent,
  getStudents,
  updateStudent,
} from '../services/studentService';
import { getAttendanceMapForDate } from '../services/attendanceService';
import { formatDisplayDate, getTodayLocalDate } from '../utils/dateUtils';
import SummaryCards from '../components/SummaryCards';
import StudentFormModal from '../components/StudentFormModal';

export default function Dashboard() {
  const { user, teacherProfile } = useAuth();
  const today = useMemo(() => getTodayLocalDate(), []);

  const [students, setStudents] = useState([]);
  const [todayAttendance, setTodayAttendance] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal state for Add / Edit student
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [editingStudent, setEditingStudent] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadDashboardData = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    setError('');
    try {
      const [studentList, attendanceMap] = await Promise.all([
        getStudents(user.uid),
        getAttendanceMapForDate(user.uid, today),
      ]);
      setStudents(studentList);
      setTodayAttendance(attendanceMap);
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [user?.uid, today]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const enrolledCount = useMemo(
    () =>
      students.filter(
        (s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128
      ).length,
    [students]
  );

  const presentTodayCount = useMemo(() => {
    const validIds = new Set(students.map((s) => s.id));
    return Object.entries(todayAttendance).filter(
      ([studentId, record]) => validIds.has(studentId) && record?.status === 'present'
    ).length;
  }, [students, todayAttendance]);

  const filteredStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return students;
    return students.filter(
      (s) =>
        s.name?.toLowerCase().includes(query) || s.rollNumber?.toLowerCase().includes(query)
    );
  }, [students, searchTerm]);

  function openAddModal() {
    setModalMode('add');
    setEditingStudent(null);
    setModalOpen(true);
  }

  function openEditModal(student) {
    setModalMode('edit');
    setEditingStudent(student);
    setModalOpen(true);
  }

  async function handleSaveStudent(formData) {
    if (modalMode === 'edit' && editingStudent) {
      await updateStudent(user.uid, editingStudent.id, formData);
    } else {
      await addStudent(user.uid, formData);
    }
    await loadDashboardData();
  }

  async function handleDeleteStudent(student) {
    const confirmed = window.confirm(
      `Delete "${student.name}" (${student.rollNumber})? This will remove the student and their saved face descriptor.`
    );
    if (!confirmed) return;

    setDeletingId(student.id);
    setError('');
    try {
      await deleteStudent(user.uid, student.id);
      setStudents((prev) => prev.filter((s) => s.id !== student.id));
    } catch (err) {
      setError(err?.message || 'Could not delete student.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
            {formatDisplayDate(today)}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Welcome back, {teacherProfile?.name || 'Teacher'}!
          </h1>
          <p className="mt-1 text-sm text-indigo-100">
            Class: <span className="font-semibold text-white">{teacherProfile?.className || 'My Class'}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/enroll"
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25"
          >
            <ScanFace className="h-4 w-4" />
            Enroll Face
          </Link>
          <Link
            to="/attendance"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
          >
            <Camera className="h-4 w-4" />
            Take Attendance
          </Link>
        </div>
      </div>

      {/* Summary Cards */}
      <SummaryCards
        totalStudents={students.length}
        enrolledFaces={enrolledCount}
        presentToday={presentTodayCount}
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Student Management Section */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Students</h2>
            <p className="text-sm text-slate-500">
              Add, edit, or delete students and enroll their faces for automatic scanning.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Student
          </button>
        </div>

        {/* Search Bar */}
        {students.length > 0 && (
          <div className="border-b border-slate-100 px-5 py-3">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by name or roll number…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white"
              />
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading students…
          </div>
        ) : students.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">No students yet</h3>
            <p className="mt-1 text-sm text-slate-500">
              Click “Add Student” to add your first student and get started.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Add First Student
            </button>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No students match “{searchTerm}”.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Roll No.</th>
                    <th className="px-5 py-3">Student Name</th>
                    <th className="px-5 py-3">Face Status</th>
                    <th className="px-5 py-3">Today</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((student) => {
                    const isEnrolled =
                      Array.isArray(student.faceDescriptor) &&
                      student.faceDescriptor.length === 128;
                    const todayRecord = todayAttendance[student.id];

                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-slate-700">
                          {student.rollNumber}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-900">
                          {student.name}
                        </td>
                        <td className="px-5 py-3.5">
                          {isEnrolled ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Enrolled
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                              Not Enrolled
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {todayRecord?.status === 'present' ? (
                            <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                              Present
                            </span>
                          ) : todayRecord?.status === 'absent' ? (
                            <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                              Absent
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Not marked</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/enroll/${student.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                            >
                              <ScanFace className="h-3.5 w-3.5" />
                              {isEnrolled ? 'Re-enroll' : 'Enroll'}
                            </Link>
                            <button
                              type="button"
                              onClick={() => openEditModal(student)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                              aria-label={`Edit ${student.name}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === student.id}
                              onClick={() => handleDeleteStudent(student)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                              aria-label={`Delete ${student.name}`}
                            >
                              {deletingId === student.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredStudents.map((student) => {
                const isEnrolled =
                  Array.isArray(student.faceDescriptor) &&
                  student.faceDescriptor.length === 128;
                const todayRecord = todayAttendance[student.id];

                return (
                  <div key={student.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-slate-900">
                          {student.name}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          Roll: {student.rollNumber}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {isEnrolled ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Face Enrolled
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                            No Face
                          </span>
                        )}
                        {todayRecord?.status === 'present' && (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                            Present Today
                          </span>
                        )}
                        {todayRecord?.status === 'absent' && (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            Absent Today
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/enroll/${student.id}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700"
                      >
                        <ScanFace className="h-4 w-4" />
                        {isEnrolled ? 'Re-enroll Face' : 'Enroll Face'}
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(student)}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === student.id}
                        onClick={() => handleDeleteStudent(student)}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-red-600 disabled:opacity-50"
                      >
                        {deletingId === student.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <StudentFormModal
        isOpen={modalOpen}
        mode={modalMode}
        initialData={editingStudent}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveStudent}
      />
    </div>
  );
}
