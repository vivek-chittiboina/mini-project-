import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  clearFaceDescriptor,
  getStudents,
  saveFaceDescriptor,
} from '../services/studentService';
import {
  clearFaceOverlay,
  detectSingleFaceDescriptor,
  drawFaceOverlay,
  loadFaceModels,
} from '../services/faceApiService';
import CameraFeed from '../components/CameraFeed';

export default function EnrollFace() {
  const { user } = useAuth();
  const { studentId: routeStudentId } = useParams();

  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(routeStudentId || '');
  const [loadingStudents, setLoadingStudents] = useState(true);

  const [modelsReady, setModelsReady] = useState(false);
  const [modelError, setModelError] = useState('');
  const [loadingModels, setLoadingModels] = useState(true);

  const [cameraActive, setCameraActive] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info', message }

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
      setModelError(err?.message || 'Failed to load facial recognition models.');
    } finally {
      setLoadingModels(false);
    }
  }, []);

  const fetchStudents = useCallback(async () => {
    if (!user?.uid) return;
    setLoadingStudents(true);
    try {
      const list = await getStudents(user.uid);
      setStudents(list);
      setSelectedStudentId((prev) => {
        if (prev && list.some((s) => s.id === prev)) return prev;
        if (routeStudentId && list.some((s) => s.id === routeStudentId)) return routeStudentId;
        return list[0]?.id || '';
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to load students.' });
    } finally {
      setLoadingStudents(false);
    }
  }, [user?.uid, routeStudentId]);

  useEffect(() => {
    loadModels();
    fetchStudents();
  }, [loadModels, fetchStudents]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) || null;
  const isSelectedEnrolled =
    Array.isArray(selectedStudent?.faceDescriptor) &&
    selectedStudent.faceDescriptor.length === 128;

  async function handleCaptureAndSave() {
    if (!selectedStudent) {
      setFeedback({ type: 'error', message: 'Please select a student first.' });
      return;
    }

    if (!modelsReady) {
      setFeedback({ type: 'error', message: 'Face recognition models are still loading.' });
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl || videoEl.readyState < 2) {
      setFeedback({
        type: 'error',
        message: 'Camera is not ready yet. Please allow camera access and wait a moment.',
      });
      return;
    }

    setCapturing(true);
    setFeedback({ type: 'info', message: 'Analyzing face… hold still and look straight at the camera.' });
    clearFaceOverlay(overlayCanvasRef.current);

    try {
      const detection = await detectSingleFaceDescriptor(videoEl);

      if (!detection) {
        setFeedback({
          type: 'error',
          message:
            'No face detected. Ensure good lighting, center your face in the frame, and try again.',
        });
        return;
      }

      drawFaceOverlay(overlayCanvasRef.current, videoEl, [
        { box: detection.box, label: selectedStudent.name, color: '#10b981' },
      ]);

      // Save ONLY the 128-element descriptor array (never raw images)
      await saveFaceDescriptor(user.uid, selectedStudent.id, detection.descriptor);

      setStudents((prev) =>
        prev.map((s) =>
          s.id === selectedStudent.id
            ? { ...s, faceDescriptor: detection.descriptor, faceEnrolledAt: new Date() }
            : s
        )
      );

      setFeedback({
        type: 'success',
        message: `Face descriptor saved for ${selectedStudent.name} (${selectedStudent.rollNumber})! No photo was stored.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to capture and save face descriptor.',
      });
    } finally {
      setCapturing(false);
    }
  }

  async function handleRemoveDescriptor() {
    if (!selectedStudent || !isSelectedEnrolled) return;
    const confirmed = window.confirm(
      `Remove the saved face descriptor for ${selectedStudent.name}?`
    );
    if (!confirmed) return;

    try {
      await clearFaceDescriptor(user.uid, selectedStudent.id);
      setStudents((prev) =>
        prev.map((s) =>
          s.id === selectedStudent.id
            ? { ...s, faceDescriptor: null, faceEnrolledAt: null }
            : s
        )
      );
      clearFaceOverlay(overlayCanvasRef.current);
      setFeedback({
        type: 'info',
        message: `Face descriptor removed for ${selectedStudent.name}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to remove face descriptor.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Face Enrollment</h1>
          <p className="text-sm text-slate-500">
            Capture a student’s facial math signature (descriptor) for automatic attendance.
          </p>
        </div>
        <Link
          to="/attendance"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Camera className="h-4 w-4" />
          Go to Attendance
        </Link>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        <p className="text-sm leading-relaxed">
          <span className="font-semibold">Privacy first:</span> Only a 128-number face descriptor
          array is saved in Cloud Firestore under your class. Raw photos and video frames are{' '}
          <span className="font-semibold">never</span> stored or uploaded.
        </p>
      </div>

      {/* Model Status Banner */}
      {loadingModels && (
        <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading AI face recognition models from jsDelivr CDN (first load may take a few seconds)…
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

      {loadingStudents ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Loading students…
        </div>
      ) : students.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <ScanFace className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            Add students before enrolling faces
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Head to the Dashboard to add your class roster first.
          </p>
          <Link
            to="/dashboard"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Go to Dashboard
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Camera Column */}
          <div className="space-y-4 lg:col-span-3">
            <CameraFeed
              active={cameraActive}
              overlayCanvasRef={overlayCanvasRef}
              onVideoReady={handleVideoReady}
            />

            {feedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-sm ${
                  feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : feedback.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-800'
                }`}
              >
                {feedback.message}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleCaptureAndSave}
                disabled={capturing || !modelsReady || !cameraActive || !selectedStudent}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {capturing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Capturing…
                  </>
                ) : (
                  <>
                    <ScanFace className="h-4 w-4" />
                    {isSelectedEnrolled ? 'Re-capture & Save Face' : 'Capture & Save Face'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  clearFaceOverlay(overlayCanvasRef.current);
                  setCameraActive((prev) => !prev);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {cameraActive ? 'Pause Camera' : 'Start Camera'}
              </button>
            </div>
          </div>

          {/* Student Selector Column */}
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <label
                htmlFor="enroll-student-select"
                className="block text-sm font-semibold text-slate-900"
              >
                Select Student
              </label>
              <select
                id="enroll-student-select"
                value={selectedStudentId}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setFeedback(null);
                  clearFaceOverlay(overlayCanvasRef.current);
                }}
                className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500"
              >
                {students.map((student) => {
                  const enrolled =
                    Array.isArray(student.faceDescriptor) &&
                    student.faceDescriptor.length === 128;
                  return (
                    <option key={student.id} value={student.id}>
                      {student.rollNumber} — {student.name} {enrolled ? '✓' : ''}
                    </option>
                  );
                })}
              </select>

              {selectedStudent && (
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{selectedStudent.name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        Roll: {selectedStudent.rollNumber}
                      </p>
                    </div>
                    {isSelectedEnrolled ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Enrolled
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                        Pending
                      </span>
                    )}
                  </div>

                  {isSelectedEnrolled && (
                    <button
                      type="button"
                      onClick={handleRemoveDescriptor}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove saved face descriptor
                    </button>
                  )}
                </div>
              )}

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Quick Roster ({students.filter((s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128).length}/{students.length} enrolled)
                </p>
                <ul className="mt-2 max-h-60 divide-y divide-slate-100 overflow-y-auto pr-1">
                  {students.map((student) => {
                    const enrolled =
                      Array.isArray(student.faceDescriptor) &&
                      student.faceDescriptor.length === 128;
                    const active = student.id === selectedStudentId;
                    return (
                      <li key={student.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(student.id);
                            setFeedback(null);
                            clearFaceOverlay(overlayCanvasRef.current);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition ${
                            active ? 'bg-indigo-50 text-indigo-800' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">
                            <span className="mr-2 font-mono text-xs text-slate-500">
                              {student.rollNumber}
                            </span>
                            {student.name}
                          </span>
                          {enrolled ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
