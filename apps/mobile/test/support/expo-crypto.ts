// expo-crypto on node:crypto. getRandomBytes is missing on purpose: the app must not call it (K-56 item 6).
import { randomUUID as nodeRandomUuid, webcrypto } from 'node:crypto';

export const randomUUID = (): string => nodeRandomUuid();
export const getRandomValues = <T extends Uint8Array<ArrayBuffer>>(array: T): T =>
  webcrypto.getRandomValues(array);
