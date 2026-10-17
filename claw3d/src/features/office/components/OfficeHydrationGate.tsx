"use client";

import { useEffect, useState, type ReactNode } from "react";

type OfficeHydrationGateProps = {
  children: ReactNode;
  fallback: ReactNode;
};

/**
 * The 3D office uses browser-only runtime state. Render the same lightweight
 * fallback on the server and during the first client render, then mount the
 * interactive office after hydration to avoid server/client text mismatches.
 */
export function OfficeHydrationGate({ children, fallback }: OfficeHydrationGateProps) {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  return hydrated ? children : fallback;
}
