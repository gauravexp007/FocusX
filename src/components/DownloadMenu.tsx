import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download } from 'lucide-react';
import { FLOW_SPRING } from './MotionPrimitives';

export interface DownloadOption {
  id: string;
  label: string;
  ext: string;
  description?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

interface DownloadMenuProps {
  options: DownloadOption[];
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
  variant?: 'icon' | 'button' | 'subtle';
  label?: string;
  disabled?: boolean;
  ariaLabel?: string;
  buttonClassName?: string;
}

/**
 * Clean icon-triggered download dropdown so frontviews never display multiple
 * separate format buttons at once.
 */
export const DownloadMenu: React.FC<DownloadMenuProps> = ({
  options,
  align = 'right',
  direction = 'down',
  variant = 'icon',
  label,
  disabled = false,
  ariaLabel = 'Download options',
  buttonClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const baseTriggerClass =
    variant === 'button'
      ? 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] transition-colors cursor-pointer whitespace-nowrap shadow-xs disabled:opacity-60'
      : variant === 'subtle'
        ? 'inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#342D3E] text-[#006948] dark:text-[#6EE7B7] hover:bg-[#FCF1F6] dark:hover:bg-[#2E273A] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60'
        : 'p-1.5 rounded-lg text-[#8A7177] hover:text-[#006948] dark:hover:text-[#6EE7B7] hover:bg-[#FCF1F6] dark:hover:bg-[#2A2334] transition-colors cursor-pointer disabled:opacity-50';

  const alignClass = align === 'left' ? 'left-0' : 'right-0';
  const dirClass = direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-1.5';

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        title={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`${baseTriggerClass} ${buttonClassName}`}
      >
        <Download className={variant === 'icon' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        {label && <span>{label}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.94, y: direction === 'up' ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: direction === 'up' ? 4 : -4 }}
            transition={FLOW_SPRING}
            onClick={(e) => e.stopPropagation()}
            className={`absolute ${alignClass} ${dirClass} z-50 min-w-[196px] rounded-xl bg-white/98 dark:bg-[#1E1928]/98 border border-[#EAE0E5] dark:border-[#383047] shadow-[0_18px_40px_-14px_rgba(24,12,30,0.38)] backdrop-blur-xl p-1.5 flex flex-col gap-0.5`}
          >
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
              Download Format
            </div>
            {options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  opt.onSelect();
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2.5 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] hover:bg-[#FCF1F6] dark:hover:bg-[#2C2538] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {opt.icon && <span className="shrink-0 text-[#006948] dark:text-[#6EE7B7]">{opt.icon}</span>}
                  <span className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="text-[10px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                        {opt.description}
                      </span>
                    )}
                  </span>
                </span>
                <span className="fx-lemon text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-[#F3E7EE] dark:bg-[#2D263A] text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                  {opt.ext}
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
