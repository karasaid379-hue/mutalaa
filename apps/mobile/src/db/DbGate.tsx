import { hide as hideSplashScreen } from 'expo-splash-screen';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { captureError } from '@/lib/telemetry';
import { startDatabaseSession, type Databases } from './open';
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
 * Opens the databases and draws nothing before they are ready: the splash screen, which features/startup holds, stays
 * until then. An error goes to the error boundary of the root layout, which takes the splash screen away itself; its
 * "retry" mounts the gate again, which opens everything from the start.
 */
export function DbGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    let mounted = true;
    const session = startDatabaseSession();
    session.ready.then(
      (databases) => {
        if (mounted) setState({ databases });
      },
      (error: unknown) => {
        if (mounted) setState({ error });
      },
    );
    return () => {
      mounted = false;
      session.end();
    };
  }, []);

  const databases = state && 'databases' in state ? state.databases : null;
  useEffect(() => {
    if (databases === null) return;
    hideSplashScreen();
    // After the first frame, when the app is idle. An error here must not stop the app: the next start tries again.
    const handle = requestIdleCallback(() => {
      try {
        reconcilePacks(databases.device);
      } catch (error) {
        captureError(error, { errorKind: 'uzlastirma' });
      }
    });
    return () => cancelIdleCallback(handle);
  }, [databases]);

  if (state === null) return null;
  if ('error' in state) throw state.error;
  return <DatabasesContext value={state.databases}>{children}</DatabasesContext>;
}
