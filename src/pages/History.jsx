import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  ScanFace,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getAttendanceDates,
  getAttendanceForDate,
} from '../services/attendanceService';
import { formatDisplayDate, formatTime, getTodayLocalDate } from '../utils/dateUtils';

export default function History() {
  const { user } = useAuth();
  const today = useMemo(() => getTodayLocalDate(), []);

  const [selectedDate, setSelectedDate] = useState(today);
  const [availableDates, setAvailableDates] = useState([]);
  const [records, setRecords] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all'); // all | present | absent
  const [loadingDates, setLoadingDates] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [error, setError] = useState('');

  const loadDates = useCallback(async () => {
    if (!user?.uid) return;
    setLoadingDates(true);
    try {
      const dates = await getAttendanceDates(user.uid);
      setAvailableDates(dates);
    } catch (err) {
      setError(err?.message || 'Failed to load recorded dates.');
    } finally {
      setLoadingDates(false);
    }
  }, [user?.uid]);

  const loadRecords = useCallback(async () => {
    if (!user?.uid || !selectedDate) return;
    setLoadingRecords(true);
    setError('');
    try {
      const data = await getAttendanceForDate(user.uid, selectedDate);
      // Sort naturally by roll number
      const sorted = [...data].sort((a, b) =>
        String(a.rollNumber || '').localeCompare(String(b.rollNumber || ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      );
      setRecords(sorted);
    } catch (err) {
      setError(err?.message || 'Failed to load attendance records.');
    } finally {
      setLoadingRecords(false);
    }
  }, [user?.uid, selectedDate]);

  useEffect(() => {
    loadDates();
  }, [loadDates]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const summary = useMemo(() => {
    const present = records.filter((r) => r.status === 'present').length;
    const absent = records.filter((r) => r.status === 'absent').length;
    return { total: records.length, present, absent };
  }, [records]);

  const filteredRecords = useMemo(() => {
    if (statusFilter === 'all') return records;
    return records.filter((r) => r.status === statusFilter);
  }, [records, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Attendance History</h1>
        <p className="text-sm text-slate-500">
          Pick any date to review recorded Present and Absent attendance.
        </p>
      </div>

      {/* Filters Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <label
              htmlFor="history-date-picker"
              className="block text-sm font-semibold text-slate-700"
            >
              Filter by Date
            </label>
            <input
              id="history-date-picker"
              type="date"
              value={selectedDate}
              max={today}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="mt-1.5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {['all', 'present', 'absent'].map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition ${
                  statusFilter === filter
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {filter === 'all' ? `All (${summary.total})` : filter === 'present' ? `Present (${summary.present})` : `Absent (${summary.absent})`}
              </button>
            ))}
          </div>
        </div>

        {/* Recorded Dates Quick Chips */}
        {!loadingDates && availableDates.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Recorded Dates
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {availableDates.slice(0, 12).map((dateStr) => (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedDate === dateStr
                      ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {dateStr}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Attendance Table / List */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Records for {formatDisplayDate(selectedDate)}
          </h2>
          <div className="flex items-center gap-3 text-xs font-medium">
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {summary.present} Present
            </span>
            <span className="inline-flex items-center gap-1 text-red-700">
              <XCircle className="h-3.5 w-3.5" />
              {summary.absent} Absent
            </span>
          </div>
        </div>

        {loadingRecords ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading records…
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CalendarClock className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No attendance records found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {records.length === 0
                ? `Nothing was recorded on ${formatDisplayDate(selectedDate)}.`
                : `No students matched the "${statusFilter}" filter for this date.`}
            </p>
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
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Method</th>
                    <th className="px-5 py-3 text-right">Time Marked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((record) => {
                    const isPresent = record.status === 'present';
                    return (
                      <tr key={record.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-slate-700">
                          {record.rollNumber}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-900">
                          {record.studentName}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              isPresent
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {isPresent ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            {isPresent ? 'Present' : 'Absent'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          {record.method === 'face' ? (
                            <span className="inline-flex items-center gap-1 text-indigo-700">
                              <ScanFace className="h-3.5 w-3.5" />
                              Face Scan
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <UserCheck className="h-3.5 w-3.5" />
                              Manual
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right text-xs text-slate-500">
                          {formatTime(record.markedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredRecords.map((record) => {
                const isPresent = record.status === 'present';
                return (
                  <div key={record.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {record.studentName}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        Roll: {record.rollNumber}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {record.method === 'face' ? 'Face Scan' : 'Manual'} •{' '}
                        {formatTime(record.markedAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isPresent
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {isPresent ? 'Present' : 'Absent'}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
