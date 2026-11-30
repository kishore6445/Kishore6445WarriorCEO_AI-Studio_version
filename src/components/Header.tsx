import React, { useState, useRef, useEffect } from 'react';
import { Bell, ChevronDown, Menu, Search, User } from 'lucide-react';
import { ExecutiveAlert, NavView, ScheduleBlock } from '../types';
import { Icon } from './ui';
import { formatWeekShortLabel } from '../utils/calendar';

const VIEW_LABELS: Record<NavView, string> = {
  today: 'Today',
  'week-and-quarter': 'Week & Quarter',
  'vision-and-mission': 'Vision & Mission',
  mastery: 'Habits & Streaks',
};

const VIEW_GROUPS: Record<NavView, string> = {
  today: 'Planning',
  'week-and-quarter': 'Planning',
  'vision-and-mission': 'Planning',
  mastery: 'Daily discipline',
};

interface HeaderProps {
  activeView: NavView;
  selectedWeek?: number;
  liveBlock?: ScheduleBlock;
  alerts: ExecutiveAlert[];
  onMarkAlertRead: (id: string) => void;
  onMarkAllAlertsRead: () => void;
  onNavigateView?: (view: NavView) => void;
  onOpenSearch: () => void;
  onOpenCalendarDrawer: () => void;
  onOpenMobileMenu: () => void;
  onExportVault: () => void;
  onResetDemoData: () => void;
  onOpenShortcuts?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  selectedWeek,
  alerts,
  onMarkAlertRead,
  onMarkAllAlertsRead,
  onNavigateView,
  onOpenSearch,
  onOpenMobileMenu,
  onExportVault,
  onResetDemoData,
  onOpenShortcuts,
}) => {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const alertsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const alertsButtonRef = useRef<HTMLButtonElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const unreadCount = alerts.filter((a) => !a.read).length;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
        setConfirmReset(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (alertsOpen) {
          setAlertsOpen(false);
          alertsButtonRef.current?.focus();
        }
        if (profileOpen) {
          setProfileOpen(false);
          setConfirmReset(false);
          profileButtonRef.current?.focus();
        }
      }
    }
    if (alertsOpen || profileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [alertsOpen, profileOpen]);

  return (
    <header className="top-0 left-0 md:left-64 right-0 min-h-14 py-2 bg-white flex flex-wrap items-center gap-2 px-4 sm:px-6 border-b border-[#E4E4E7] justify-between sticky z-sticky">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="md:hidden w-10 h-10 rounded-[8px] bg-[#F7F7F8] flex items-center justify-center text-[#18181B] hover:bg-[#E4E4E7] transition-colors cursor-pointer"
          aria-label="Open navigation menu"
          title="Open navigation menu"
        >
          <Icon icon={Menu} size="md" />
        </button>
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0 text-[13px]">
          {activeView !== 'today' && onNavigateView ? (
            <>
              <button
                type="button"
                onClick={() => onNavigateView('today')}
                className="text-[#5F6368] hover:text-[#18181B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Today
              </button>
              <span aria-hidden="true" className="text-[#D4D4D8] shrink-0">/</span>
            </>
          ) : (
            <>
              <span className="hidden sm:inline text-[#5F6368] whitespace-nowrap shrink-0">
                {VIEW_GROUPS[activeView]}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#D4D4D8] shrink-0">/</span>
            </>
          )}
          <span
            aria-current={activeView === 'week-and-quarter' && selectedWeek ? undefined : 'page'}
            className="font-semibold text-[#18181B] break-words"
          >
            {VIEW_LABELS[activeView]}
          </span>
          {activeView === 'week-and-quarter' && selectedWeek && (
            <>
              <span aria-hidden="true" className="text-[#D4D4D8] shrink-0">/</span>
              <span
                aria-current="page"
                className="text-[13px] text-[#7C5E24] font-semibold whitespace-nowrap shrink-0 tabular-nums"
              >
                {formatWeekShortLabel(selectedWeek)}
              </span>
            </>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search workspace"
          title="Search workspace (Ctrl+K)"
          className="h-9 px-3 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] flex items-center justify-center gap-2 text-[#5F6368] hover:text-[#18181B] hover:border-[#D4D4D8] transition-colors cursor-pointer"
        >
          <Icon icon={Search} size="sm" />
          <span className="hidden sm:inline text-[13px] text-[#5F6368] whitespace-nowrap">
            Search…
          </span>
          <kbd className="hidden lg:inline font-sans text-[12px] text-[#5F6368] bg-white px-1.5 py-0.5 rounded border border-[#E4E4E7]">
            Ctrl+K
          </kbd>
        </button>

        <div className="relative" ref={alertsRef}>
          <button
            ref={alertsButtonRef}
            type="button"
            onClick={() => setAlertsOpen((prev) => !prev)}
            aria-label={
              unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
            }
            title={
              unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
            }
            aria-expanded={alertsOpen}
            className="relative w-9 h-9 rounded-[8px] bg-[#F7F7F8] border border-[#E4E4E7] flex items-center justify-center text-[#5F6368] hover:text-[#18181B] hover:border-[#D4D4D8] transition-colors cursor-pointer"
          >
            <Icon icon={Bell} size="sm" />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B42318] text-white text-[12px] font-semibold flex items-center justify-center leading-none tabular-nums"
              >
                {unreadCount}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div
              role="region"
              aria-label="Notifications"
              className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 max-w-[calc(100vw-2rem)] bg-white rounded-[12px] border border-[#E4E4E7] shadow-popover z-overlay overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[#E4E4E7] bg-[#F7F7F8] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold text-[#18181B]">
                    Notifications
                  </span>
                  <span className="text-[12px] text-[#5F6368] tabular-nums">
                    {unreadCount} unread
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllAlertsRead}
                    className="text-[12px] font-medium text-[#7C5E24] hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#E4E4E7] max-h-72 overflow-y-auto">
                {alerts.length === 0 ? (
                  <div className="px-4 py-6 text-center space-y-1">
                    <p className="text-[14px] font-semibold text-[#18181B]">
                      All clear
                    </p>
                    <p className="text-[12px] text-[#5F6368] leading-snug">
                      No urgent alerts need attention right now.
                    </p>
                  </div>
                ) : (
                  alerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        onMarkAlertRead(alert.id);
                        if (alert.targetView && onNavigateView) {
                          onNavigateView(alert.targetView);
                          setAlertsOpen(false);
                        }
                      }}
                      className={`w-full text-left p-4 hover:bg-[#F7F7F8] transition-colors flex flex-col gap-1 cursor-pointer ${
                        alert.read ? 'bg-[#FAFAFA]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[12px] font-medium ${
                            alert.severity === 'critical'
                              ? 'text-[#B42318]'
                              : alert.severity === 'priority'
                              ? 'text-[#B45309]'
                              : 'text-[#5F6368]'
                          }`}
                        >
                          {alert.severity === 'critical'
                            ? 'Urgent'
                            : alert.severity === 'priority'
                            ? 'Needs attention'
                            : 'Focus tip'}{' '}
                          · {alert.time}
                        </span>
                        <div className="flex items-center gap-2">
                          {!alert.read && (
                            <span className="text-[12px] text-[#7C5E24] font-semibold">
                              Unread
                            </span>
                          )}
                          {alert.targetView && (
                            <span className="text-[12px] text-[#7C5E24]">
                              {VIEW_LABELS[alert.targetView]} →
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[14px] text-[#18181B] font-semibold">{alert.title}</span>
                      <span className="text-[13px] text-[#5F6368]">{alert.detail}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-[#E4E4E7]" />

        <div className="relative" ref={profileRef}>
          <button
            ref={profileButtonRef}
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setConfirmReset(false);
            }}
            aria-expanded={profileOpen}
            aria-label="CEO Office workspace menu"
            title="CEO Office workspace menu"
            className="flex items-center gap-2 px-2 py-1 rounded-[8px] hover:bg-[#F7F7F8] transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-[8px] bg-[#1E1F22] flex items-center justify-center shrink-0">
              <Icon icon={User} size="sm" className="text-white" />
            </div>
            <div className="hidden md:flex flex-col text-left">
              <span className="text-[13px] font-semibold text-[#18181B] leading-tight whitespace-nowrap">
                CEO Office
              </span>
              <span className="text-[12px] text-[#5F6368] leading-tight whitespace-nowrap">
                Workspace
              </span>
            </div>
            <Icon
              icon={ChevronDown}
              size="xs"
              className={`text-[#5F6368] hidden md:block transition-transform ${profileOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {profileOpen && (
            <div
              role="region"
              aria-label="CEO Office workspace menu"
              className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white rounded-[12px] border border-[#E4E4E7] shadow-popover z-overlay overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[#E4E4E7] bg-[#F7F7F8]">
                <p className="text-[14px] font-semibold text-[#18181B]">Chief Executive</p>
                <p className="text-[12px] text-[#5F6368]">Saved automatically in browser</p>
              </div>
              <div className="p-2 space-y-1">
                {onOpenShortcuts && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenShortcuts();
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[#F7F7F8] text-[14px] font-normal text-[#18181B] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>Keyboard shortcuts</span>
                    <kbd className="font-sans text-[12px] text-[#5F6368] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E4E4E7]">
                      ?
                    </kbd>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onExportVault();
                    setProfileOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[#F7F7F8] text-[14px] font-normal text-[#18181B] cursor-pointer"
                >
                  Export executive brief
                </button>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="w-full text-left px-3 py-2 rounded-[8px] hover:bg-[#FEF2F2] text-[14px] font-normal text-[#B42318] cursor-pointer"
                  >
                    Reset demo data
                  </button>
                ) : (
                  <div className="p-3 rounded-[8px] bg-[#FEF2F2] border border-[#B42318]/25 space-y-2">
                    <p className="text-[12px] font-medium text-[#B42318]">
                      Restore original sample data?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="flex-1 px-2 py-1.5 rounded-[6px] bg-white border border-[#E4E4E7] text-[12px] font-medium text-[#18181B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onResetDemoData();
                          setConfirmReset(false);
                          setProfileOpen(false);
                        }}
                        className="flex-1 px-2 py-1.5 rounded-[6px] bg-[#B42318] text-white text-[12px] font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
