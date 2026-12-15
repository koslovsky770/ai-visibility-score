"use client";

import { useEffect, useState } from "react";

const STAGES = [
  "מתחברים לאתר…",
  "סורקים את דף הבית…",
  "מאתרים עד 100 עמודים באתר (אודות, צור קשר, שירותים, בלוג)…",
  "בודקים מבנה, כותרות ונתונים מובנים בכל עמוד…",
  "מנתחים את התוכן לפי קריטריוני AI Visibility…",
  "מחשבים ציון ומרכיבים את הדוח המלא…",
];

const STAGE_INTERVAL_MS = 4500;

export default function ScanningLoader() {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStageIndex((i) => Math.min(i + 1, STAGES.length - 1));
    }, STAGE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const progress = ((stageIndex + 1) / STAGES.length) * 100;

  return (
    <div className="px-2 py-10 text-center sm:py-16">
      <div className="relative mx-auto flex h-40 w-40 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-[#A7E3DA] [animation:ring-pulse_2.8s_ease-out_infinite]" />
        <span className="absolute inset-0 rounded-full border border-[#A7E3DA] [animation:ring-pulse_2.8s_ease-out_infinite] [animation-delay:0.9s]" />
        <span className="absolute inset-0 rounded-full border border-[#A7E3DA] [animation:ring-pulse_2.8s_ease-out_infinite] [animation-delay:1.8s]" />
        <span className="brand-dot h-8 w-8" />
      </div>

      <p className="mt-10 text-3xl font-extrabold text-[#0B2B27] sm:text-4xl">ה-AI קורא את כל האתר שלכם</p>

      <p key={stageIndex} className="stage-in mx-auto mt-5 min-h-[3.5rem] max-w-md text-lg text-slate-500 sm:text-xl">
        {STAGES[stageIndex]}
      </p>

      <div className="mx-auto mt-8 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[#DDEFEC]">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#0E9F8E_0%,#22C55E_100%)] transition-[width] duration-700 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="mt-3 text-sm text-slate-400">בדיקה מלאה יכולה לקחת עד כמה דקות. אפשר להשאיר את הדף פתוח.</p>
    </div>
  );
}
