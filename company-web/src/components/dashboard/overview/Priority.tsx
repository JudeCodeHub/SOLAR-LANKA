"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { Task } from "./tasks";
import { button, focus, heading, rule, textLink } from "./shared";

/** How many are queued behind the first before the rest are asked for. */
const QUEUED = 5;

const DOT = { urgent: "bg-red-600", soon: "bg-[var(--brand-orange)]", new: "bg-gray-400" };

/** One thing to do first, with everything else queued behind it. */
export function Priority({ tasks }: { tasks: Task[] }) {
  const [all, setAll] = useState(false);
  const [first, ...rest] = tasks;

  return (
    <section aria-labelledby="attention">
      <h2 id="attention" className={heading}>
        Needs attention
      </h2>
      {!first ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-gray-600">
          <CircleCheck aria-hidden className="h-5 w-5 text-green-600" />
          No outstanding items
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-14">
          <div className="rounded-3xl bg-[#fff0e0] p-7">
            <p className="text-sm text-orange-900">Priority</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-balance text-gray-900">{first.title}</p>
            <p className="mt-2 text-sm text-gray-800">{[first.name, first.detail].filter(Boolean).join(" · ")}</p>
            <Link href={first.href} className={`mt-5 ${button}`}>
              {first.action}
            </Link>
          </div>
          {rest.length > 0 && (
            <div>
              <ul>
                {(all ? rest : rest.slice(0, QUEUED)).map((task) => (
                  <li key={task.key} className={rule}>
                    <Link href={task.href} className={`group flex items-center gap-3 py-3 text-sm ${focus}`}>
                      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[task.urgency]}`} />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-gray-900 group-hover:text-orange-700">{task.title}</span>
                        <span className="text-gray-700"> · {task.name}</span>
                      </span>
                      <span className="max-w-[40%] shrink-0 truncate text-gray-600">{task.detail}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {rest.length > QUEUED && (
                <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={`mt-2 ${textLink}`}>
                  {all ? "Show fewer" : "Show all"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
