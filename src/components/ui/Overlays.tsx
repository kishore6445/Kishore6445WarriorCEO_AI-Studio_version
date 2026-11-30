import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Icon } from './Icon';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  banner?: React.ReactNode;
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl';
  align?: 'center' | 'top';
  panelRef?: React.RefObject<HTMLDivElement | null>;
  closeButtonRef?: React.RefObject<HTMLButtonElement | null>;
  children: React.ReactNode;
  contentClassName?: string;
}

const DIALOG_WIDTH: Record<NonNullable<DialogProps['maxWidth']>, string> = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  titleId,
  title,
  subtitle,
  icon,
  headerActions,
  footer,
  banner,
  maxWidth = 'xl',
  align = 'center',
  panelRef,
  closeButtonRef,
  children,
  contentClassName = 'p-space-lg space-y-6',
}) => {
  const internalRef = useRef<HTMLDivElement>(null);
  const resolvedRef = panelRef ?? internalRef;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-modal flex justify-center bg-primary/40 backdrop-blur-xs p-0 sm:p-4 ${
        align === 'top' ? 'items-start sm:pt-16' : 'items-end sm:items-center'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={resolvedRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`bg-surface-container-lowest w-full ${DIALOG_WIDTH[maxWidth]} rounded-t-lg sm:rounded-lg shadow-modal border border-outline-variant overflow-hidden max-h-[92dvh] flex flex-col`}
      >
        <div className="px-space-lg py-space-md border-b border-surface-container-high flex items-center justify-between gap-3 bg-surface-container-low/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              {subtitle && <span className="font-telemetry-sm text-secondary font-semibold block">{subtitle}</span>}
              <h2 id={titleId} className="type-section-title text-primary truncate">
                {title}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              title="Close dialog"
              className="w-10 h-10 rounded text-outline hover:text-primary hover:bg-surface-container active:bg-surface-container-high active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary flex items-center justify-center transition-[color,background-color,transform] duration-fast cursor-pointer shrink-0"
            >
              <Icon icon={X} size="sm" />
            </button>
          </div>
        </div>

        <div className={`flex-1 min-h-0 overflow-y-auto custom-h-scroll ${contentClassName}`}>
          {children}
        </div>

        {banner}

        {footer && (
          <div className="px-space-lg py-space-md pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-space-md border-t border-surface-container-high bg-surface-container-low/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  banner?: React.ReactNode;
  footer?: React.ReactNode;
  drawerRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onClose,
  titleId,
  title,
  subtitle,
  icon,
  headerActions,
  banner,
  footer,
  drawerRef,
  children,
}) => (
  <>
    <div
      onClick={onClose}
      className={`fixed inset-0 bg-[#1E1F22]/40 z-backdrop transition-opacity duration-normal ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden="true"
    />
    <aside
      ref={drawerRef}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-labelledby={titleId}
      tabIndex={-1}
      className={`fixed top-0 right-0 bottom-0 w-full max-w-md bg-white z-overlay border-l border-[#E4E4E7] font-sans text-[#18181B] flex flex-col transform transition-[transform,visibility] duration-normal ease-executive ${
        open ? 'translate-x-0 visible' : 'translate-x-full invisible pointer-events-none'
      }`}
    >
      <div className="px-4 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-2 bg-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[17px] leading-[1.3] font-semibold text-[#18181B] truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-[12px] leading-[1.35] font-normal text-[#5F6368] truncate tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            title="Close panel"
            className="w-10 h-10 rounded-[8px] text-[#5F6368] hover:text-[#18181B] hover:bg-[#F7F7F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C5E24] flex items-center justify-center transition-colors duration-fast cursor-pointer shrink-0"
          >
            <Icon icon={X} size="sm" />
          </button>
        </div>
      </div>

      {banner}

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>

      {footer && (
        <div className="px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 border-t border-[#E4E4E7] bg-[#F7F7F8] shrink-0">
          {footer}
        </div>
      )}
    </aside>
  </>
);
