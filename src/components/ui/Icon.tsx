import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type IconSize = 'xs' | 'sm' | 'md' | 'lg';

/** Defined 4px-aligned icon size scale */
export const ICON_SIZE_PX: Record<IconSize, number> = {
  xs: 12,
  sm: 16,
  md: 20,
  lg: 24,
};

/** Consistent visual weight across the entire workspace */
export const ICON_STROKE_WIDTH = {
  regular: 1.75,
  emphasis: 2.25,
} as const;

export interface IconProps {
  icon: LucideIcon;
  size?: IconSize;
  emphasis?: boolean;
  label?: string;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({
  icon: LucideComponent,
  size = 'sm',
  emphasis = false,
  label,
  className = '',
}) => (
  <LucideComponent
    size={ICON_SIZE_PX[size]}
    strokeWidth={emphasis ? ICON_STROKE_WIDTH.emphasis : ICON_STROKE_WIDTH.regular}
    aria-hidden={label ? undefined : true}
    aria-label={label}
    role={label ? 'img' : undefined}
    focusable="false"
    className={`shrink-0 ${className}`.trim()}
  />
);
