import React, { useState } from 'react';
import { cn } from '../lib/utils';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  className?: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

export function Tooltip({ content, children, className, position = 'top' }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);

  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  const arrowClasses = {
    top: 'top-full left-1/2 -translate-x-1/2 border-t-bg-secondary',
    bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-bg-secondary',
    left: 'left-full top-1/2 -translate-y-1/2 border-l-bg-secondary',
    right: 'right-full top-1/2 -translate-y-1/2 border-r-bg-secondary',
  };

  return (
    <div 
      className={cn("relative flex items-center", className)}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
    >
      {children}
      {isVisible && (
        <div 
          className={cn(
            "absolute z-50 px-2 py-1 text-[10px] font-medium text-text-primary bg-bg-secondary border border-border-primary rounded shadow-lg whitespace-nowrap pointer-events-none animate-in fade-in zoom-in duration-150",
            positionClasses[position]
          )}
          role="tooltip"
        >
          {content}
          <div className={cn(
            "absolute border-4 border-transparent",
            arrowClasses[position]
          )} />
        </div>
      )}
    </div>
  );
}
