/**
 * A small JSON secret in userData, encrypted with Electron's safeStorage.
 * safeStorage is Keychain-backed on macOS and DPAPI-backed on Windows, so the
 * file is unreadable off this user account on both.
 *
 * Written whole or not at all, waiting out a short lock (atomicFile.ts).
 * Without encryption (a Linux box with no keyring) nothing is saved: the
 * secret then lives for this session only.
 */
import fs from 'fs';
import path from 'path';
import { throughLockSync, writeFileAtomicSync } from './atomicFile';

export interface SecretStorageDeps {
    userDataDir: string;
    safeStorage: {
        isEncryptionAvailable(): boolean;
        encryptString(plainText: string): Buffer;
        decryptString(encrypted: Buffer): string;
    };
}

export function saveSecretJson(deps: SecretStorageDeps, fileName: string, value: unknown): boolean {
    if (!deps.safeStorage.isEncryptionAvailable()) {
        console.warn(`[SecretFile] Encryption not available, ${fileName} kept for this session only`);
        return false;
    }
    writeFileAtomicSync(path.join(deps.userDataDir, fileName), deps.safeStorage.encryptString(JSON.stringify(value)));
    return true;
}

export function loadSecretJson<T>(deps: SecretStorageDeps, fileName: string): T | null {
    const target = path.join(deps.userDataDir, fileName);
    try {
        if (!fs.existsSync(target) || !deps.safeStorage.isEncryptionAvailable()) return null;
        return JSON.parse(deps.safeStorage.decryptString(throughLockSync(() => fs.readFileSync(target)))) as T;
    } catch (error) {
        console.error(`[SecretFile] Could not read ${fileName}:`, error);
        return null;
    }
}

export function removeSecretFile(deps: SecretStorageDeps, fileName: string): void {
    const target = path.join(deps.userDataDir, fileName);
    try {
        if (fs.existsSync(target)) fs.unlinkSync(target);
    } catch (error) {
        console.error(`[SecretFile] Could not remove ${fileName}:`, error);
    }
}
