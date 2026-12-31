import crypto from 'node:crypto';
import os from 'node:os';

/**
 * Local community LicenseManager stub.
 * Does NOT spoof paid licenses, verify remote keys, or contact billing servers.
 * Local/BYOK features are enabled independently via local-edition access policy.
 */
export class LicenseManager {
  private static instance: LicenseManager | null = null;
  private readonly hardwareId: string;

  private constructor() {
    this.hardwareId = crypto
      .createHash('sha256')
      .update(`${os.hostname()}-${os.platform()}-${os.arch()}-local`)
      .digest('hex')
      .slice(0, 32);
  }

  public static getInstance(): LicenseManager {
    if (!LicenseManager.instance) {
      LicenseManager.instance = new LicenseManager();
    }
    return LicenseManager.instance;
  }

  public isPremium(): boolean {
    return false;
  }

  public async isPremiumAsync(_at?: 'startup' | 'periodic'): Promise<boolean> {
    return false;
  }

  public storedLicenceState(): 'held' | 'none' | 'unreadable' {
    return 'none';
  }

  public getLicenseDetails(): { isPremium: boolean; plan?: string; provider?: string } {
    return { isPremium: false };
  }

  public getHardwareId(): string {
    return this.hardwareId;
  }

  public async activateLicense(_key: string): Promise<{ success: boolean; error: string }> {
    return { success: false, error: 'Remote license activation is disabled in this local build.' };
  }

  public async activateWithApiKey(
    _key: string,
    _at?: string,
    _origin?: string,
  ): Promise<{ success: boolean; error: string }> {
    return { success: false, error: 'Remote API key activation is disabled in this local build.' };
  }

  public deactivate(): { success: boolean } {
    return { success: true };
  }

  public getProLicenceForDownload(): null {
    return null;
  }

  public getLicenceForIdentity(): null {
    return null;
  }
}
