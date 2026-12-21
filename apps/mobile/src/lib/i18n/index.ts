// Public API of the interface texts (A21.6; Mobil mimari 14).
import { tr, type MessageKey } from './tr';

export { trLower, trUpper } from './case';
export type { MessageKey } from './tr';

/** The text of `key`; every `{name}` in it is replaced by `params.name`. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let text: string = tr[key];
  for (const [name, value] of Object.entries(params ?? {})) {
    text = text.split(`{${name}}`).join(String(value));
  }
  return text;
}
