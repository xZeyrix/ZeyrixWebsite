"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import CheckIcon from "@/src/icons/check.svg";

export type SelectorProps = {
  /** Where the list opens relative to the button, and which edges are aligned. */
  placement: "top-left" | "bottom-right";
  /** The choice is shown but cannot be changed (a call keeps the modes it started with). */
  locked?: boolean;
  /** Only the icon on the button, where there is no room for the name. */
  compact?: boolean;
  /** Extra classes of the name on the button, to drop it on narrow screens. */
  labelClassName?: string;
};

type OptionSelectorProps<T extends string> = SelectorProps & {
  title: string;
  lockedText: string;
  value: T;
  onChange: (value: T) => void;
  options: {
    value: T;
    Icon: typeof CheckIcon;
    name: string;
    description: string;
  }[];
};

/**
 * A button with a list of modes. On narrow screens the list is anchored to the
 * nearest positioned parent, not to the button, so that it stays on the screen.
 */
export function OptionSelector<T extends string>({
  placement,
  locked = false,
  compact = false,
  labelClassName,
  title,
  lockedText,
  value,
  onChange,
  options,
}: OptionSelectorProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="sm:relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((shown) => !shown)}
        aria-expanded={open}
        aria-label={`${title}: ${current.name}`}
        title={compact ? `${title}: ${current.name}` : undefined}
        className="h-8 px-2 flex items-center gap-1.5 rounded-lg text-caption text-foreground-secondary hover:bg-elevated hover:cursor-pointer transition-colors"
      >
        <current.Icon className="size-4" />
        {!compact && <span className={labelClassName}>{current.name}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className={`
              absolute z-20 w-72 p-1.5 rounded-2xl border border-border bg-surface text-left
              shadow-xl shadow-black/30 light:shadow-black/10
              ${placement === "top-left" ? "bottom-full left-0 mb-2 origin-bottom-left" : "top-full right-0 mt-2 origin-top-right"}
            `}
          >
            <p className="px-2.5 pt-1.5 pb-2 text-caption text-foreground-muted">
              {title}
            </p>
            {options.map(({ value: option, Icon, name, description }) => (
              <button
                key={option}
                type="button"
                disabled={locked}
                aria-pressed={value === option}
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className={`
                  w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition-colors
                  enabled:hover:cursor-pointer enabled:hover:bg-elevated disabled:opacity-60
                  ${value === option ? "bg-elevated" : ""}
                `}
              >
                <Icon
                  className={`size-6 shrink-0 mt-0.5 ${value === option ? "text-primary" : "text-foreground-muted"}`}
                />
                <span className="flex-1 min-w-0">
                  <span className="block text-body-sm font-medium text-foreground">
                    {name}
                  </span>
                  <span className="block text-caption text-foreground-muted">
                    {description}
                  </span>
                </span>
                {value === option && (
                  <CheckIcon className="size-3 shrink-0 mt-1.5 text-primary" />
                )}
              </button>
            ))}
            {locked && (
              <p className="px-2.5 py-1.5 text-caption text-warning">
                {lockedText}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
