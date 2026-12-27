import { useEffect, type RefObject } from "react";

/**
 * While the mobile menu is open, the rest of the page is out of reach:
 * it does not scroll (neither by wheel nor by touch) and it is `inert`,
 * so neither a click nor the Tab key gets to it. Only the header and the menu panel stay live.
 */
export function useMenuLock(
  active: boolean,
  headerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!active) return;

    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    // Walk up from every live element to <body> and make the siblings on the way inert.
    const live = [headerRef.current, panelRef.current].filter(
      (element): element is HTMLElement => element !== null,
    );
    const inerted: HTMLElement[] = [];

    for (const element of live) {
      for (let node: HTMLElement | null = element; node && node !== body; node = node.parentElement) {
        const parent: HTMLElement | null = node.parentElement;
        if (!parent) break;

        for (const sibling of Array.from(parent.children)) {
          if (!(sibling instanceof HTMLElement)) continue;
          // A sibling that holds a live element must stay as it is; its own siblings are handled deeper.
          if (live.some((item) => sibling === item || sibling.contains(item))) continue;
          if (sibling.inert) continue;

          sibling.inert = true;
          inerted.push(sibling);
        }
      }
    }

    return () => {
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
      for (const element of inerted) element.inert = false;
    };
  }, [active, headerRef, panelRef]);
}
