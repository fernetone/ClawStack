"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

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
  const hydrated = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  return hydrated ? children : fallback;
}
