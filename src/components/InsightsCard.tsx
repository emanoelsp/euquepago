import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { Insight } from "@/lib/finance/insights";

export function InsightsCard({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) return null;
  return (
    <section className="card">
      <h2 className="card-title">Vale saber</h2>
      <ul className="mt-2 divide-y divide-line">
        {insights.map((insight) => {
          const Icon = insight.tone === "attention" ? ArrowUpRight : ArrowDownRight;
          return (
            <li key={insight.id} className="flex gap-3 py-3 text-sm">
              <Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${insight.tone === "attention" ? "text-outflow" : "text-inflow"}`}
                aria-hidden="true"
              />
              {insight.text}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
