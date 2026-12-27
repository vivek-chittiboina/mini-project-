import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { isFirebaseConfigured, missingEnvVars } from '../config/firebase';

export default function FirebaseNotice() {
  if (isFirebaseConfigured) {
    return null;
  }

  return (
    <div
      role="alert"
      className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
    >
      <div className="mx-auto flex max-w-6xl items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="text-sm leading-relaxed">
          <p className="font-semibold">Firebase setup required</p>
          <p className="mt-0.5 text-amber-800">
            The app is running in safe preview mode because your Firebase environment variables are
            not configured yet. Copy <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">.env.example</code>{' '}
            to <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">.env</code>, add your
            Firebase keys, and restart the dev server.
          </p>
          {missingEnvVars.length > 0 && (
            <p className="mt-1 text-xs text-amber-700">
              Missing: {missingEnvVars.join(', ')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
