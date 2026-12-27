import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { assertFirebaseConfigured, db } from '../config/firebase';

/**
 * Returns all attendance records for a given date (YYYY-MM-DD).
 */
export async function getAttendanceForDate(teacherUid, dateStr) {
  assertFirebaseConfigured();
  const recordsRef = collection(db, 'teachers', teacherUid, 'attendance', dateStr, 'records');
  const snapshot = await getDocs(recordsRef);
  return snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
}

/**
 * Returns a lookup map keyed by studentId for a given date.
 */
export async function getAttendanceMapForDate(teacherUid, dateStr) {
  const records = await getAttendanceForDate(teacherUid, dateStr);
  const map = {};
  for (const record of records) {
    map[record.studentId || record.id] = record;
  }
  return map;
}

/**
 * Lists all recorded attendance date strings (YYYY-MM-DD), newest first.
 */
export async function getAttendanceDates(teacherUid) {
  assertFirebaseConfigured();
  const datesRef = collection(db, 'teachers', teacherUid, 'attendance');
  const snapshot = await getDocs(datesRef);
  const dates = snapshot.docs.map((docSnap) => docSnap.data()?.date || docSnap.id);
  return dates.sort((a, b) => b.localeCompare(a));
}

/**
 * Automatically marks a student Present via facial recognition.
 * Uses a Firestore transaction so the same student cannot be marked Present twice on the same day.
 */
export async function markAttendanceAuto(teacherUid, dateStr, student) {
  assertFirebaseConfigured();

  const dateDocRef = doc(db, 'teachers', teacherUid, 'attendance', dateStr);
  const recordRef = doc(
    db,
    'teachers',
    teacherUid,
    'attendance',
    dateStr,
    'records',
    student.id
  );

  const result = await runTransaction(db, async (transaction) => {
    const existingSnap = await transaction.get(recordRef);

    if (existingSnap.exists() && (existingSnap.data()?.status === 'present' || existingSnap.data()?.method === 'manual')) {
      return { alreadyMarked: true, record: { id: existingSnap.id, ...existingSnap.data() } };
    }

    const recordData = {
      studentId: student.id,
      studentName: student.name,
      rollNumber: student.rollNumber,
      status: 'present',
      method: 'face',
      markedAt: serverTimestamp(),
    };

    transaction.set(
      dateDocRef,
      {
        date: dateStr,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    transaction.set(recordRef, recordData);

    return { alreadyMarked: false, record: recordData };
  });

  return result;
}

/**
 * Manually sets a student's attendance status ("present" or "absent") for a date.
 */
export async function markAttendanceManual(teacherUid, dateStr, student, status) {
  assertFirebaseConfigured();

  if (status !== 'present' && status !== 'absent') {
    throw new Error('Status must be "present" or "absent".');
  }

  const dateDocRef = doc(db, 'teachers', teacherUid, 'attendance', dateStr);
  const recordRef = doc(
    db,
    'teachers',
    teacherUid,
    'attendance',
    dateStr,
    'records',
    student.id
  );

  const recordData = {
    studentId: student.id,
    studentName: student.name,
    rollNumber: student.rollNumber,
    status,
    method: 'manual',
    markedAt: serverTimestamp(),
  };

  await setDoc(
    dateDocRef,
    {
      date: dateStr,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await setDoc(recordRef, recordData);

  return {
    ...recordData,
    markedAt: new Date(),
  };
}
