"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import CloseIcon from "@/src/icons/close.svg";
import { AppearanceSection } from "./AppearanceSection";
import { DangerSection } from "./DangerSection";
import { SessionsSection } from "./SessionsSection";

const SECTIONS = ["appearance", "sessions", "danger"] as const;
type Section = (typeof SECTIONS)[number];

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Props = {
  onClose: () => void;
  onDeleted: () => void;
};

/** The settings in a dialog above everything else, mounted only while it is open. */
export function SettingsOverlay({ onClose, onDeleted }: Props) {
  const t = useTranslations("settings");
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState<Section>("appearance");

  // Latest `onClose` for the key handler without re-subscribing on every render.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Page scroll lock, and focus back on the opener when the dialog goes away.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;
      // The links of a folded list (the languages) are `inert`: they cannot take focus, so they are not the ends.
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => !item.closest("[inert]"),
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-999 flex items-center justify-center bg-black/80 px-3 py-4 sm:px-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex h-[36rem] max-h-full w-full max-w-2xl flex-col rounded-2xl border border-border bg-background outline-none"
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-6 border-b border-border px-6">
          <h2 id={titleId} className="min-w-0 truncate text-h3 text-foreground">
            {t("title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="-mr-2 p-2 text-foreground-secondary transition-colors hover:cursor-pointer hover:text-primary"
          >
            <CloseIcon className="size-3.5" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col px-6 sm:flex-row sm:gap-8">
          <nav
            className="flex shrink-0 gap-6 overflow-x-auto border-b border-border sm:w-40 sm:flex-col sm:gap-1 sm:overflow-visible sm:border-b-0 sm:py-6"
            aria-label={t("title")}
          >
            {SECTIONS.map((name) => {
              const current = section === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-current={current ? "page" : undefined}
                  onClick={() => setSection(name)}
                  className={`whitespace-nowrap border-b-2 py-3 text-left text-nav transition-colors hover:cursor-pointer hover:text-primary sm:whitespace-normal sm:border-b-0 sm:border-l-2 sm:py-2.5 sm:pl-3 ${
                    current ? "border-primary text-primary" : "border-transparent text-foreground-secondary"
                  }`}
                >
                  {t(`sections.${name}`)}
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto py-6">
            {section === "appearance" && <AppearanceSection />}
            {section === "sessions" && <SessionsSection />}
            {section === "danger" && <DangerSection onDeleted={onDeleted} />}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
