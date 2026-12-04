"use client";

import { LayoutDashboard, CheckSquare, CalendarDays, Menu } from "lucide-react";
import NovaOrb from "./nova-orb";
import { summonNova } from "./nova";
import { useA11y } from "./accessibility";
import type { PageIntent, PageName } from "./intents";

type Props = {
  activePage: PageName;
  onNavigate: (page: PageName, intent?: PageIntent) => void;
  onOpenMenu: () => void;
};

/** Phone-style bottom bar: the four places people go most, with Nova in the middle. */
export default function MobileNav({ activePage, onNavigate, onOpenMenu }: Props) {
  const { motionReduced } = useA11y();

  const item = (page: PageName, label: string, Icon: typeof Menu) => {
    const on = activePage === page;
    return (
      <button
        onClick={() => onNavigate(page)}
        aria-current={on ? "page" : undefined}
        className={`flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium ${on ? "text-cyan-200" : "text-white/70"}`}
      >
        <Icon size={21} aria-hidden />
        {label}
      </button>
    );
  };

  return (
    <nav aria-label="Quick navigation" className="nova-mobile-nav fixed inset-x-0 bottom-0 z-[85] flex items-end px-2 pb-[max(env(safe-area-inset-bottom),6px)] pt-1 lg:hidden">
      {item("Overview", "Home", LayoutDashboard)}
      {item("Tasks", "Tasks", CheckSquare)}
      <button
        onClick={() => summonNova({ listen: true })}
        aria-label="Talk to Nova"
        className="-mt-7 flex flex-1 flex-col items-center gap-0.5 text-[11px] font-semibold text-white"
      >
        <span className="nova-mobile-orb block h-[60px] w-[60px] overflow-hidden rounded-full">
          <NovaOrb state="idle" size={60} reducedMotion={motionReduced} />
        </span>
        Nova
      </button>
      {item("Planner", "Calendar", CalendarDays)}
      <button onClick={onOpenMenu} className="flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium text-white/70">
        <Menu size={21} aria-hidden />
        More
      </button>
    </nav>
  );
}
