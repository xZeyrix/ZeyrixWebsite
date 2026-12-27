"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import CloseIcon from "@/src/icons/close.svg";
import ArrowIcon from "@/src/icons/arrowBasic.svg";
import { useDatabases } from "@/src/hooks/useDatabases";
import { ConnectDatabaseForm } from "./ConnectDatabaseForm";
import { DatabaseDetails } from "./DatabaseDetails";
import { DatabaseList } from "./DatabaseList";
import { EditDatabaseForm } from "./EditDatabaseForm";

type View =
  | { name: "list" }
  | { name: "connect" }
  | { name: "details"; id: string }
  | { name: "edit"; id: string };

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Props = {
  onClose: () => void;
  /** Close the overlay and put a request for the agent into the message box. */
  onCreateWithAgent: () => void;
};

/**
 * The databases of the user in a dialog above everything else. It is rendered
 * into document.body: the sidebar it is opened from is clipped and, on mobile,
 * transformed, which would trap a fixed element.
 *
 * It is mounted only while it is open, so the list (and every form with a
 * password in it) starts empty each time and nothing stays in memory after.
 */
export function DatabasesOverlay({ onClose, onCreateWithAgent }: Props) {
  const t = useTranslations("databases");
  const api = useDatabases();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ name: "list" });

  const selected =
    view.name === "details" || view.name === "edit"
      ? api.databases.find((database) => database.id === view.id)
      : undefined;

  // A database that disappeared (deleted elsewhere, or access taken away)
  // cannot be shown: go back to the list instead of an empty page.
  const effectiveView: View =
    (view.name === "details" || view.name === "edit") &&
    !selected &&
    !api.loading
      ? { name: "list" }
      : view;

  function back() {
    if (effectiveView.name === "edit") {
      setView({ name: "details", id: effectiveView.id });
    } else if (effectiveView.name === "list") {
      onClose();
    } else {
      setView({ name: "list" });
    }
  }

  // Latest `back` for the key handler without re-subscribing on every render.
  const backRef = useRef(back);
  useEffect(() => {
    backRef.current = back;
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
        backRef.current();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((item) => item.offsetParent !== null);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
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

  const title =
    effectiveView.name === "connect"
      ? t("connectTitle")
      : effectiveView.name === "edit"
        ? t("editTitle")
        : effectiveView.name === "details" && selected
          ? t("detailsTitle")
          : t("title");

  return createPortal(
    <div
      className="fixed inset-0 z-999 flex items-center justify-center bg-black/80 px-3 py-4 sm:px-6"
      onMouseDown={(event) => {
        // Only the list may be dismissed by a click outside: a click that
        // ends a text selection above a half-filled form must not throw it away.
        if (event.target === event.currentTarget && effectiveView.name === "list") {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-full w-full max-w-2xl flex-col rounded-2xl border border-border bg-surface outline-none"
      >
        <div className="flex shrink-0 items-center gap-1 border-b border-border px-3 py-3 sm:px-5">
          {effectiveView.name !== "list" && (
            <button
              type="button"
              onClick={back}
              aria-label={t("back")}
              className="rounded-lg p-3 text-foreground-muted hover:cursor-pointer hover:bg-elevated hover:text-foreground"
            >
              <ArrowIcon className="size-3 rotate-180" />
            </button>
          )}
          <h2
            id={titleId}
            className="min-w-0 flex-1 truncate px-2 text-h3 text-foreground"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="rounded-lg p-3 text-foreground-muted hover:cursor-pointer hover:bg-elevated hover:text-foreground"
          >
            <CloseIcon className="size-3" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
          {effectiveView.name === "list" && (
            <DatabaseList
              api={api}
              onOpen={(id) => setView({ name: "details", id })}
              onConnect={() => setView({ name: "connect" })}
              onCreateWithAgent={onCreateWithAgent}
            />
          )}

          {effectiveView.name === "connect" && (
            <ConnectDatabaseForm
              api={api}
              onCancel={() => setView({ name: "list" })}
              onConnected={(id) => setView({ name: "details", id })}
            />
          )}

          {effectiveView.name === "details" && selected && (
            <DatabaseDetails
              // A fresh state (confirmations, typed text) per database.
              key={selected.id}
              database={selected}
              api={api}
              onEdit={() => setView({ name: "edit", id: selected.id })}
              onGone={() => setView({ name: "list" })}
            />
          )}

          {effectiveView.name === "edit" && selected && (
            <EditDatabaseForm
              key={selected.id}
              database={selected}
              api={api}
              onCancel={() => setView({ name: "details", id: selected.id })}
              onSaved={() => setView({ name: "details", id: selected.id })}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
