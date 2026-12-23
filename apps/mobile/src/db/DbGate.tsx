import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { openDatabases, type Databases } from './open';
import { reconcilePacks } from './reconcile';

const DatabasesContext = createContext<Databases | null>(null);

/** The open databases; only below DbGate. */
export function useDatabases(): Databases {
  const databases = use(DatabasesContext);
  if (databases === null) throw new Error('useDatabases yalniz DbGate altinda kullanilir.');
  return databases;
}

type State = { databases: Databases } | { error: unknown } | null;

/**
 * Opens the databases and draws nothing before they are ready: the splash screen stays. An error goes to the error
 * boundary of the root layout; its "retry" mounts the gate again, which opens everything from the start.
 */
export function DbGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    let mounted = true;
    openDatabases().then(
      (databases) => {
        if (mounted) setState({ databases });
      },
      (error: unknown) => {
        if (mounted) setState({ error });
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  const databases = state && 'databases' in state ? state.databases : null;
  useEffect(() => {
    if (databases === null) return;
    // After the first frame, when the app is idle.
    const handle = requestIdleCallback(() => reconcilePacks(databases.device));
    return () => cancelIdleCallback(handle);
  }, [databases]);

  if (state === null) return null;
  if ('error' in state) throw state.error;
  return <DatabasesContext value={state.databases}>{children}</DatabasesContext>;
}
