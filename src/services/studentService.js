import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { assertFirebaseConfigured, db } from '../config/firebase';

export function normalizeRollNumber(rollNumber) {
  return String(rollNumber || '').trim().toLowerCase();
}

function getStudentsCollection(teacherUid) {
  assertFirebaseConfigured();
  return collection(db, 'teachers', teacherUid, 'students');
}

function sortStudentsByRoll(list) {
  return [...list].sort((a, b) =>
    String(a.rollNumber || '').localeCompare(String(b.rollNumber || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );
}

/**
 * Fetches all students belonging to a teacher, sorted naturally by roll number.
 */
export async function getStudents(teacherUid) {
  const snapshot = await getDocs(getStudentsCollection(teacherUid));
  const students = snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
  return sortStudentsByRoll(students);
}

/**
 * Checks whether a roll number already exists in the teacher's class
 * (case-insensitive and trimmed). Optionally ignores one student ID when editing.
 */
export async function ensureUniqueRollNumber(teacherUid, rollNumber, excludeStudentId = null) {
  const normalized = normalizeRollNumber(rollNumber);
  if (!normalized) {
    throw new Error('Roll number is required.');
  }

  const q = query(
    getStudentsCollection(teacherUid),
    where('rollNumberNormalized', '==', normalized)
  );
  const snapshot = await getDocs(q);

  const duplicate = snapshot.docs.find((docSnap) => docSnap.id !== excludeStudentId);
  if (duplicate) {
    const existing = duplicate.data();
    throw new Error(
      `Roll number "${rollNumber.trim()}" is already used by ${existing.name || 'another student'}.`
    );
  }

  return normalized;
}

/**
 * Adds a new student under teachers/{uid}/students.
 */
export async function addStudent(teacherUid, { name, rollNumber }) {
  const cleanName = String(name || '').trim();
  const cleanRoll = String(rollNumber || '').trim();

  if (!cleanName) {
    throw new Error('Student name is required.');
  }

  const rollNumberNormalized = await ensureUniqueRollNumber(teacherUid, cleanRoll);

  const payload = {
    name: cleanName,
    rollNumber: cleanRoll,
    rollNumberNormalized,
    faceDescriptor: null,
    faceEnrolledAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(getStudentsCollection(teacherUid), payload);
  return { id: docRef.id, ...payload };
}

/**
 * Updates a student's name and/or roll number with duplicate protection.
 */
export async function updateStudent(teacherUid, studentId, { name, rollNumber }) {
  const cleanName = String(name || '').trim();
  const cleanRoll = String(rollNumber || '').trim();

  if (!cleanName) {
    throw new Error('Student name is required.');
  }

  const rollNumberNormalized = await ensureUniqueRollNumber(teacherUid, cleanRoll, studentId);

  const studentRef = doc(db, 'teachers', teacherUid, 'students', studentId);
  await updateDoc(studentRef, {
    name: cleanName,
    rollNumber: cleanRoll,
    rollNumberNormalized,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Deletes a student record under teachers/{uid}/students/{studentId}.
 */
export async function deleteStudent(teacherUid, studentId) {
  assertFirebaseConfigured();
  const studentRef = doc(db, 'teachers', teacherUid, 'students', studentId);
  await deleteDoc(studentRef);
}

/**
 * Saves ONLY the 128-number face descriptor array (never raw photos) in Firestore.
 */
export async function saveFaceDescriptor(teacherUid, studentId, descriptorArray) {
  assertFirebaseConfigured();

  if (!Array.isArray(descriptorArray) || descriptorArray.length !== 128) {
    throw new Error('Invalid face descriptor. Expected 128 numeric values.');
  }

  // Ensure every element is a plain finite JavaScript number (Firestore rejects Float32Array)
  const sanitized = descriptorArray.map((val) => Number(val));
  if (sanitized.some((val) => !Number.isFinite(val))) {
    throw new Error('Face descriptor contains invalid values. Please try scanning again.');
  }

  const studentRef = doc(db, 'teachers', teacherUid, 'students', studentId);
  await updateDoc(studentRef, {
    faceDescriptor: sanitized,
    faceEnrolledAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Clears a student's saved face descriptor without deleting the student record.
 */
export async function clearFaceDescriptor(teacherUid, studentId) {
  assertFirebaseConfigured();
  const studentRef = doc(db, 'teachers', teacherUid, 'students', studentId);
  await updateDoc(studentRef, {
    faceDescriptor: null,
    faceEnrolledAt: null,
    updatedAt: serverTimestamp(),
  });
}
