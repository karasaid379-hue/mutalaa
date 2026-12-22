import type { ReactNode } from 'react';

/** A23 opens the databases and runs the migrations here and draws nothing before that; until then it passes through. */
export function DbGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
