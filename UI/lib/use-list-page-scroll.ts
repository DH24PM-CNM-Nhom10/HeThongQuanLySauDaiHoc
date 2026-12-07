"use client";

import { useLayoutEffect, useRef } from "react";

/** Reset only this list, after the next page is ready to render. */
export function useListPageScroll(page: number, ready = true) {
  const listRef = useRef<HTMLDivElement>(null);
  const previousPage = useRef(page);
  const pending = useRef(false);

  useLayoutEffect(() => {
    if (previousPage.current !== page) {
      previousPage.current = page;
      pending.current = true;
    }
    const list = listRef.current;
    if (!pending.current || !ready || !list) return;
    list.scrollTop = 0;
    // Preserve horizontal position; reveal the list if the outer page was scrolled.
    if (list.getBoundingClientRect().top < 0) {
      list.scrollIntoView({ block: "start", behavior: "auto" });
    }
    pending.current = false;
  }, [page, ready]);

  return listRef;
}
