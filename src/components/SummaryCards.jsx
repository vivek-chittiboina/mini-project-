import React from 'react';
import { CheckCircle2, ScanFace, Users } from 'lucide-react';

export default function SummaryCards({ totalStudents, enrolledFaces, presentToday }) {
  const cards = [
    {
      label: 'Total Students',
      value: totalStudents,
      subtitle: 'Registered in class',
      icon: Users,
      iconBg: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Enrolled Faces',
      value: enrolledFaces,
      subtitle:
        totalStudents > 0
          ? `${Math.round((enrolledFaces / totalStudents) * 100)}% face-ready`
          : 'Ready for scanning',
      icon: ScanFace,
      iconBg: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Present Today',
      value: presentToday,
      subtitle:
        totalStudents > 0
          ? `${Math.max(0, totalStudents - presentToday)} not marked present`
          : 'Today’s attendance',
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map(({ label, value, subtitle, icon: Icon, iconBg }) => (
        <div
          key={label}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500">{label}</p>
              <p className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900">
                {value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
            </div>
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
              <Icon className="h-5 w-5" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
