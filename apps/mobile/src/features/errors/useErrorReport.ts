import { useEffect } from 'react';

import { captureError } from '@/lib/telemetry';

/** Reports an error that a boundary caught, once per error. The data sending policy applies (lib/telemetry). */
export function useErrorReport(error: Error, errorKind: 'kok_siniri' | 'ekran_siniri'): void {
  useEffect(() => {
    captureError(error, { errorKind });
  }, [error, errorKind]);
}
