import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * A ref that always holds the value of the last committed render.
 * For callbacks and long-lived effects that must read the current value without being recreated by it.
 */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);

  useLayoutEffect(() => {
    ref.current = value;
  });

  return ref;
}
