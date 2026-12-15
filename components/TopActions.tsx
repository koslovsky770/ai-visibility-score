import type { TopAction } from "@/lib/types";
import Reveal from "./Reveal";

export default function TopActions({ actions }: { actions: TopAction[] }) {
  return (
    <div>
      <h3 className="mb-5 text-2xl font-extrabold text-[#0B2B27] sm:text-3xl">5 הפעולות החשובות ביותר עכשיו</h3>
      <ol className="space-y-4">
        {actions.map((action, i) => (
          <Reveal key={i}>
            <li className="flex gap-4 rounded-[24px] border border-[#DDEFEC] bg-white p-5 shadow-[0_10px_30px_rgba(14,159,142,0.08)] sm:p-6">
              <span className="text-4xl font-extrabold leading-none text-[#0E9F8E]/30 sm:text-5xl">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="text-lg font-bold text-slate-900">{action.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{action.detail}</p>
              </div>
            </li>
          </Reveal>
        ))}
      </ol>
    </div>
  );
}
