import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { assertFirebaseConfigured, auth, db, isFirebaseConfigured } from '../config/firebase';

const AuthContext = createContext(null);

function getFriendlyAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    default:
      return error?.message || 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [teacherProfile, setTeacherProfile] = useState(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        try {
          const profileRef = doc(db, 'teachers', firebaseUser.uid);
          const profileSnap = await getDoc(profileRef);
          if (profileSnap.exists()) {
            setTeacherProfile(profileSnap.data());
          } else {
            setTeacherProfile({
              name: firebaseUser.displayName || 'Teacher',
              className: 'My Class',
              email: firebaseUser.email || '',
            });
          }
        } catch (err) {
          console.error('Failed to load teacher profile:', err);
          setTeacherProfile({
            name: firebaseUser.displayName || 'Teacher',
            className: 'My Class',
            email: firebaseUser.email || '',
          });
        }
      } else {
        setTeacherProfile(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  async function register({ name, className, email, password }) {
    assertFirebaseConfigured();
    try {
      const cleanName = name.trim();
      const cleanClass = className.trim();
      const cleanEmail = email.trim().toLowerCase();

      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const firebaseUser = credential.user;

      await updateProfile(firebaseUser, { displayName: cleanName });

      const profileData = {
        name: cleanName,
        className: cleanClass,
        email: cleanEmail,
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'teachers', firebaseUser.uid), profileData);
      setTeacherProfile(profileData);
      return firebaseUser;
    } catch (error) {
      throw new Error(getFriendlyAuthError(error));
    }
  }

  async function login(email, password) {
    assertFirebaseConfigured();
    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );
      return credential.user;
    } catch (error) {
      throw new Error(getFriendlyAuthError(error));
    }
  }

  async function logout() {
    if (!isFirebaseConfigured || !auth) {
      setUser(null);
      setTeacherProfile(null);
      return;
    }
    await signOut(auth);
  }

  const value = {
    user,
    teacherProfile,
    loading,
    isFirebaseConfigured,
    register,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
