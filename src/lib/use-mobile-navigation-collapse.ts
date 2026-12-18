"use client";

import { useEffect, useRef, useState } from "react";
import { getMobileNavigationCollapsedState } from "./mobile-navigation-scroll";

export function useMobileNavigationCollapse() {
  const [collapsed, setCollapsed] = useState(false);
  const lastDirectionY = useRef(0);

  useEffect(() => {
    lastDirectionY.current = window.scrollY;

    function updateNavigation() {
      if (window.matchMedia("(min-width: 1024px)").matches) {
        lastDirectionY.current = window.scrollY;
        setCollapsed(false);
        return;
      }

      const currentY = window.scrollY;
      const nextState = getMobileNavigationCollapsedState(
        lastDirectionY.current,
        currentY,
      );
      if (nextState !== null) {
        lastDirectionY.current = currentY;
        setCollapsed(nextState);
      }
    }

    window.addEventListener("scroll", updateNavigation, { passive: true });
    window.addEventListener("resize", updateNavigation);
    return () => {
      window.removeEventListener("scroll", updateNavigation);
      window.removeEventListener("resize", updateNavigation);
    };
  }, [collapsed]);

  return [collapsed, setCollapsed] as const;
}
