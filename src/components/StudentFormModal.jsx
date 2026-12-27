import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';

export default function StudentFormModal({
  isOpen,
  mode = 'add',
  initialData = null,
  onClose,
  onSubmit,
}) {
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(initialData?.name || '');
      setRollNumber(initialData?.rollNumber || '');
      setError('');
      setSubmitting(false);
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedRoll = rollNumber.trim();

    if (!trimmedName) {
      setError('Please enter the student name.');
      return;
    }

    if (!trimmedRoll) {
      setError('Please enter a roll number.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({ name: trimmedName, rollNumber: trimmedRoll });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save student. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="student-modal-title" className="text-lg font-bold text-slate-900">
            {mode === 'edit' ? 'Edit Student' : 'Add New Student'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-sm text-slate-500">
          {mode === 'edit'
            ? 'Update the student details. Duplicate roll numbers in the same class are blocked.'
            : 'Add a student to your class. Each roll number must be unique (case-insensitive).'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="student-name" className="block text-sm font-medium text-slate-700">
              Student Name
            </label>
            <input
              id="student-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Priya Sharma"
              autoFocus
              required
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="student-roll" className="block text-sm font-medium text-slate-700">
              Roll Number
            </label>
            <input
              id="student-roll"
              type="text"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g., CS-101"
              required
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
            />
            <p className="mt-1 text-xs text-slate-500">
              Extra spaces and capitalization are ignored when checking for duplicates.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'edit' ? 'Save Changes' : 'Add Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
