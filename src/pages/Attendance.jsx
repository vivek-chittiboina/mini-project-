import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ScanFace,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getStudents } from '../services/studentService';
import {
  getAttendanceMapForDate,
  markAttendanceAuto,
  markAttendanceManual,
} from '../services/attendanceService';
import {
  buildFaceMatcher,
  clearFaceOverlay,
  detectAllFacesWithDescriptors,
  drawFaceOverlay,
  loadFaceModels,
} from '../services/faceApiService';
import { formatDisplayDate, formatTime, getTodayLocalDate } from '../utils/dateUtils';
import CameraFeed from '../components/CameraFeed';

export default function Attendance() {
  const { user } = useAuth();
  const today = useMemo(() => getTodayLocalDate(), []);

  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const markedPresentRef = useRef(new Set());
  const markingInFlightRef = useRef(new Set());

  const [students, setStudents] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});
  const [loadingData, setLoadingData] = useState(true);

  const [modelsReady, setModelsReady] = useState(false);
  const [loadingModels, setLoadingModels] = useState(true);
  const [modelError, setModelError] = useState('');

  const [scanning, setScanning] = useState(true);
  const [lastEvents, setLastEvents] = useState([]);
  const [error, setError] = useState('');
  const [updatingStudentId, setUpdatingStudentId] = useState(null);

  const handleVideoReady = useCallback((videoEl) => {
    videoRef.current = videoEl;
  }, []);

  const loadModels = useCallback(async () => {
    setLoadingModels(true);
    setModelError('');
    try {
      await loadFaceModels();
      setModelsReady(true);
    } catch (err) {
      setModelError(err?.message || 'Failed to load face recognition models.');
    } finally {
      setLoadingModels(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!user?.uid) return;
    setLoadingData(true);
    setError('');
    try {
      const [studentList, todayMap] = await Promise.all([
        getStudents(user.uid),
        getAttendanceMapForDate(user.uid, today),
      ]);
      setStudents(studentList);
      setAttendanceMap(todayMap);

      const alreadyPresent = new Set();
      Object.entries(todayMap).forEach(([id, record]) => {
        if (record?.status === 'present') {
          alreadyPresent.add(id);
        }
      });
      markedPresentRef.current = alreadyPresent;
    } catch (err) {
      setError(err?.message || 'Failed to load attendance data.');
    } finally {
      setLoadingData(false);
    }
  }, [user?.uid, today]);

  useEffect(() => {
    loadModels();
    loadData();
  }, [loadModels, loadData]);

  const studentById = useMemo(() => {
    const map = {};
    students.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [students]);

  const enrolledCount = useMemo(
    () =>
      students.filter(
        (s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128
      ).length,
    [students]
  );

  const faceMatcher = useMemo(() => buildFaceMatcher(students), [students]);

  const presentCount = useMemo(() => {
    const validIds = new Set(students.map((s) => s.id));
    return Object.entries(attendanceMap).filter(
      ([id, rec]) => validIds.has(id) && rec?.status === 'present'
    ).length;
  }, [students, attendanceMap]);

  // Live face scanning loop using sequential setTimeout (prevents overlapping inference on phones)
  useEffect(() => {
    if (!scanning || !modelsReady || !faceMatcher || !user?.uid) {
      clearFaceOverlay(overlayCanvasRef.current);
      return undefined;
    }

    let cancelled = false;
    let timerId = null;

    async function scanFrame() {
      if (cancelled) return;

      const videoEl = videoRef.current;
      if (videoEl && videoEl.readyState >= 2) {
        try {
          const detections = await detectAllFacesWithDescriptors(videoEl);
          if (cancelled) return;

          const overlayItems = [];

          for (const det of detections) {
            const match = faceMatcher.findBestMatch(det.descriptor);
            if (match.label === 'unknown') {
              overlayItems.push({
                box: det.box,
                label: 'Unknown',
                color: '#ef4444',
              });
              continue;
            }

            const matchedStudent = studentById[match.label];
            if (!matchedStudent) continue;

            const isAlreadyPresent = markedPresentRef.current.has(matchedStudent.id);

            overlayItems.push({
              box: det.box,
              label: isAlreadyPresent
                ? `${matchedStudent.name} (Marked)`
                : matchedStudent.name,
              color: isAlreadyPresent ? '#f59e0b' : '#10b981',
            });

            // Only attempt auto-marking if not already marked or currently being written
            if (
              !isAlreadyPresent &&
              !markingInFlightRef.current.has(matchedStudent.id)
            ) {
              markingInFlightRef.current.add(matchedStudent.id);
              markAttendanceAuto(user.uid, today, matchedStudent)
                .then((res) => {
                  markedPresentRef.current.add(matchedStudent.id);
                  if (!res.alreadyMarked && !cancelled) {
                    const localRecord = {
                      ...res.record,
                      markedAt: new Date(),
                    };
                    setAttendanceMap((prev) => ({
                      ...prev,
                      [matchedStudent.id]: localRecord,
                    }));
                    setLastEvents((prev) => [
                      {
                        id: `${matchedStudent.id}-${Date.now()}`,
                        text: `Marked ${matchedStudent.name} (${matchedStudent.rollNumber}) Present`,
                        time: new Date(),
                      },
                      ...prev.slice(0, 4),
                    ]);
                  }
                })
                .catch((err) => {
                  if (!cancelled) {
                    setError(err?.message || 'Failed to save automatic attendance mark.');
                  }
                })
                .finally(() => {
                  markingInFlightRef.current.delete(matchedStudent.id);
                });
            }
          }

          drawFaceOverlay(overlayCanvasRef.current, videoEl, overlayItems);
        } catch (err) {
          console.error('Face scan frame error:', err);
        }
      }

      if (!cancelled) {
        timerId = window.setTimeout(scanFrame, 700);
      }
    }

    scanFrame();

    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [scanning, modelsReady, faceMatcher, studentById, today, user?.uid]);

  async function handleManualToggle(student, status) {
    setUpdatingStudentId(student.id);
    setError('');
    try {
      const saved = await markAttendanceManual(user.uid, today, student, status);
      setAttendanceMap((prev) => ({
        ...prev,
        [student.id]: saved,
      }));
      if (status === 'present') {
        markedPresentRef.current.add(student.id);
      } else {
        markedPresentRef.current.delete(student.id);
      }
    } catch (err) {
      setError(err?.message || 'Could not update attendance status.');
    } finally {
      setUpdatingStudentId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Take Attendance</h1>
          <p className="text-sm text-slate-500">
            {formatDisplayDate(today)} • {presentCount} / {students.length} Present
          </p>
        </div>

        <button
          type="button"
          onClick={() => setScanning((prev) => !prev)}
          className={`inline-flex items-center justify-center gap-2 self-start rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition ${
            scanning
              ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          {scanning ? (
            <>
              <Pause className="h-4 w-4" />
              Pause Scanner
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Resume Scanner
            </>
          )}
        </button>
      </div>

      {loadingModels && (
        <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading facial recognition models from jsDelivr CDN…
        </div>
      )}

      {modelError && (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{modelError}</span>
          <button
            type="button"
            onClick={loadModels}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {!loadingData && students.length > 0 && enrolledCount === 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <ScanFace className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <span>
              No student faces are enrolled yet. Enroll faces to enable automatic scanning, or use
              the manual Present/Absent buttons below.
            </span>
          </div>
          <Link
            to="/enroll"
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Enroll Faces
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Live Camera Scanner */}
        <div className="space-y-4 lg:col-span-3">
          <CameraFeed
            active={scanning && enrolledCount > 0}
            overlayCanvasRef={overlayCanvasRef}
            onVideoReady={handleVideoReady}
          />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Recognized & marked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Already marked today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              Unknown face
            </span>
          </div>

          {lastEvents.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Recent Auto Marks
              </h2>
              <ul className="mt-2 space-y-2">
                {lastEvents.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      {event.text}
                    </span>
                    <span className="shrink-0 text-xs text-emerald-700">
                      {formatTime(event.time)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Manual Fallback Roster */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">Class Roster (Manual Fallback)</h2>
              <p className="text-xs text-slate-500">
                Toggle Present or Absent manually for any student.
              </p>
            </div>

            {loadingData ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                Loading roster…
              </div>
            ) : students.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Camera className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-sm text-slate-600">No students added yet.</p>
                <Link
                  to="/dashboard"
                  className="mt-3 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Add Students
                </Link>
              </div>
            ) : (
              <ul className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
                {students.map((student) => {
                  const record = attendanceMap[student.id];
                  const isPresent = record?.status === 'present';
                  const isAbsent = record?.status === 'absent';
                  const isBusy = updatingStudentId === student.id;

                  return (
                    <li key={student.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {student.name}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            Roll: {student.rollNumber}
                          </p>
                        </div>

                        {record ? (
                          <div className="flex flex-col items-end gap-0.5 text-right">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                isPresent
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {isPresent ? 'Present' : 'Absent'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {record.method === 'face' ? 'Face Scan' : 'Manual'} •{' '}
                              {formatTime(record.markedAt)}
                            </span>
                          </div>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            Unmarked
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleManualToggle(student, 'present')}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                            isPresent
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          {isBusy && !isPresent ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Present
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleManualToggle(student, 'absent')}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                            isAbsent
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700'
                          }`}
                        >
                          {isBusy && !isAbsent ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          Absent
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
