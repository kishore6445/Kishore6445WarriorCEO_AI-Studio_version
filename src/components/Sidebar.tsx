import React, { useRef } from 'react';
import { Award, Calendar, CalendarRange, Compass, Shield, X } from 'lucide-react';
import { NavView } from '../types';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Icon } from './ui';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  badges?: Partial<Record<NavView, number>>;
  badgeLabels?: Partial<Record<NavView, string>>;
}

const NAV_GROUPS: { label: string; items: { id: NavView; label: string }[] }[] = [
  {
    label: 'Planning',
    items: [
      { id: 'today', label: 'Today' },
      { id: 'week-and-quarter', label: 'Week & Quarter' },
      { id: 'vision-and-mission', label: 'Vision & Mission' },
    ],
  },
  {
    label: 'Daily discipline',
    items: [{ id: 'mastery', label: 'Habits & Streaks' }],
  },
];

function NavIcon({ id }: { id: NavView }) {
  switch (id) {
    case 'today':
      return <Icon icon={Calendar} size="sm" className="text-current" />;
    case 'week-and-quarter':
      return <Icon icon={CalendarRange} size="sm" className="text-current" />;
    case 'vision-and-mission':
      return <Icon icon={Compass} size="sm" className="text-current" />;
    case 'mastery':
      return <Icon icon={Award} size="sm" className="text-current" />;
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  mobileOpen,
  onCloseMobile,
  badgeLabels,
}) => {
  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useDialogFocus({
    open: mobileOpen,
    containerRef: asideRef,
    initialFocusRef: closeButtonRef,
  });

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-[#18181B]/40 backdrop-blur-xs z-backdrop md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        ref={asideRef}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label={mobileOpen ? 'Primary navigation menu' : undefined}
        tabIndex={mobileOpen ? -1 : undefined}
        className={`fixed left-0 top-0 h-dvh w-64 max-w-[85vw] overflow-y-auto bg-[#1E1F22] z-overlay flex flex-col justify-between transition-transform duration-normal md:translate-x-0 md:visible pb-[env(safe-area-inset-bottom)] ${
          mobileOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'
        }`}
      >
        <div className="flex flex-col">
          <div className="px-5 pt-6 pb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-[8px] bg-[#2C2D31] flex items-center justify-center shrink-0">
                <Icon icon={Shield} size="sm" className="text-[#C9A45C]" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[16px] leading-[1.25] font-bold text-white tracking-tight truncate">
                  CEO Board
                </span>
                <span className="text-[12px] leading-[1.3] text-[#9CA3AF] truncate">
                  Executive workspace
                </span>
              </div>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onCloseMobile}
              className="md:hidden w-10 h-10 rounded-[8px] text-[#D1D5DB] hover:bg-white/10 flex items-center justify-center cursor-pointer"
              aria-label="Close navigation"
              title="Close navigation"
            >
              <Icon icon={X} size="sm" />
            </button>
          </div>

          <nav className="px-3 pt-4 space-y-6" aria-label="Primary navigation">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <span className="px-3 text-[12px] leading-[1.35] font-normal text-[#9CA3AF] block mb-2">
                  {group.label}
                </span>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const active = activeView === item.id;
                    const labelBadge = badgeLabels?.[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectView(item.id);
                          onCloseMobile();
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-left transition-[color,background-color] duration-fast cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A45C] ${
                          active
                            ? 'bg-white text-[#18181B] font-bold text-[14px]'
                            : 'text-[#D1D5DB] hover:bg-white/10 hover:text-white font-normal text-[14px]'
                        }`}
                      >
                        <NavIcon id={item.id} />
                        <span className="flex-1 min-w-0 truncate">{item.label}</span>
                        {labelBadge && (
                          <span
                            className={`text-[12px] tabular-nums shrink-0 ${
                              active ? 'text-[#5F6368] font-medium' : 'text-[#9CA3AF] font-normal'
                            }`}
                          >
                            {labelBadge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="px-5 py-4 border-t border-white/10">
          <p className="text-[12px] leading-[1.4] text-[#9CA3AF]">
            Changes save automatically in this browser
          </p>
        </div>
      </aside>
    </>
  );
};

interface MobileBottomNavProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  badges?: Partial<Record<NavView, number>>;
}

const MOBILE_NAV_ITEMS: { id: NavView; shortLabel: string; ariaLabel: string }[] = [
  { id: 'today', shortLabel: 'Today', ariaLabel: 'Today' },
  { id: 'week-and-quarter', shortLabel: 'Week', ariaLabel: 'Week & Quarter' },
  { id: 'vision-and-mission', shortLabel: 'Vision', ariaLabel: 'Vision & Mission' },
  { id: 'mastery', shortLabel: 'Habits', ariaLabel: 'Habits & Streaks' },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  onSelectView,
}) => {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-sticky bg-white border-t border-[#E4E4E7] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4">
        {MOBILE_NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-label={item.ariaLabel}
              aria-current={active ? 'page' : undefined}
              className={`min-h-14 py-2 px-1 flex flex-col items-center justify-center gap-1 border-t-2 transition-colors duration-fast cursor-pointer ${
                active
                  ? 'border-[#C9A45C] text-[#18181B] font-semibold bg-[#FFFCF5]'
                  : 'border-transparent text-[#5F6368] hover:text-[#18181B] font-normal'
              }`}
            >
              <NavIcon id={item.id} />
              <span className="text-[12px] leading-tight text-center">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
