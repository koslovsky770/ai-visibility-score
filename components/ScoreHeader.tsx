"use client";

import { useEffect, useState } from "react";
import type { AnalysisReport } from "@/lib/types";
import BrandDot from "./BrandDot";

function useCountUp(target: number, durationMs = 1400): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

function ringColors(ratio: number): [string, string] {
  if (ratio >= 0.75) return ["#0E9F8E", "#22C55E"];
  if (ratio >= 0.4) return ["#F59E0B", "#FBBF24"];
  return ["#F43F5E", "#FB7185"];
}

export default function ScoreHeader({ report }: { report: AnalysisReport }) {
  const shown = useCountUp(report.totalScore);
  const ratio = report.totalScore / 100;
  const [c1, c2] = ringColors(ratio);
  const R = 88;
  const C = 2 * Math.PI * R;
  const [dash, setDash] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDash(C * ratio));
    return () => cancelAnimationFrame(id);
  }, [C, ratio]);

  return (
    <div className="rounded-[32px] border border-[#DDEFEC] bg-white p-7 text-center shadow-[0_18px_50px_rgba(14,159,142,0.14)] sm:p-12">
      <p className="flex items-center justify-center gap-2 text-sm font-medium text-slate-500">
        <BrandDot className="h-2 w-2" />
        {report.business.name} · <span dir="ltr">{report.analyzedUrl}</span>
      </p>

      <p className="mt-6 text-base font-medium text-slate-500">הציון שלך</p>

      <div className="relative mx-auto mt-4 h-[230px] w-[230px] sm:h-[260px] sm:w-[260px]">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
          <defs>
            <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c1} />
              <stop offset="100%" stopColor={c2} />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r={R} fill="none" stroke="#EAF4F2" strokeWidth="10" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke="url(#scoreGrad)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${C}`}
            style={{ transition: "stroke-dasharray 1.4s cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-7xl font-extrabold leading-none text-[#0B2B27] sm:text-8xl">{shown}</span>
          <span dir="ltr" className="mt-1 text-xl font-semibold text-slate-400">/100</span>
        </div>
      </div>

      <p className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl">{report.tier.label}</p>
      <p className="text-sm text-slate-400">טווח {report.tier.range}</p>

      <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-slate-500">
        הציון משקף מוכנות ונראות דיגיטלית לפי קריטריונים מוגדרים של בהירות, סמכות, תוכן, מבנה
        ונגישות טכנית — הוא <span className="font-semibold">אינו</span> מבטיח הופעה בתשובות של
        ChatGPT, Gemini, Google AI Overviews או כל מנוע AI אחר.
      </p>
    </div>
  );
}
