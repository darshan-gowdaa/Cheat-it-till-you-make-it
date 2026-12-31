import React from 'react';
import { HardDrive, Lock, Sliders } from 'lucide-react';
import { SettingsRow, SettingsSectionHeading } from './settings/SettingsRow';
import { APP_FEATURE_VERSION } from '../utils/appVersion';
import appIconMac from '../assets/about/app-icon-mac.webp';
import appIconWin from '../assets/about/app-icon-win.webp';
import { isMac } from '../utils/platformUtils';

const ROW_GROUP = 'rounded-xl border bg-transparent border-transparent';

interface AboutSectionProps {
  onNavigate?: (tab: string) => void;
  onOpenModes?: () => void;
  onOpenProfile?: () => void;
  onOpenSearch?: () => void;
  onOpenMeeting?: (id: string) => void;
}

export const AboutSection: React.FC<AboutSectionProps> = () => {
  const appVersion = import.meta.env.VITE_APP_VERSION || APP_FEATURE_VERSION;
  const buildCommit = import.meta.env.VITE_BUILD_COMMIT || '';
  const shortCommit = buildCommit && buildCommit !== 'unknown' ? buildCommit.slice(0, 7) : null;
  const versionLine = `Version ${appVersion}${shortCommit ? ` (${shortCommit})` : ''}`;

  return (
    <div className="space-y-6 pb-10" data-settings-stagger>
      <header className="flex flex-col items-center text-center pt-1">
        <img
          src={isMac ? appIconMac : appIconWin}
          alt=""
          className={isMac ? 'w-[88px] h-[88px]' : 'w-[76px] h-[76px] my-1.5'}
          draggable={false}
        />
        <h2 className="mt-2 text-[22px] leading-7 font-bold tracking-[-0.02em] text-text-primary">
          Cheat it till you make it!
        </h2>
        <div className="mt-0.5 text-xs text-text-secondary tabular-nums select-text">{versionLine}</div>
      </header>

      <section>
        <SettingsSectionHeading
          title="Local Build"
          subtitle="All local & BYOK features unlocked on your device."
        />
        <div className={ROW_GROUP}>
          <SettingsRow
            icon={<HardDrive size={20} />}
            title="Stored on your device"
            description="Local database for meetings, notes, modes, profile, and role insight."
          />
          <SettingsRow
            icon={<Sliders size={20} />}
            title="You decide what is sent"
            description="Use your own API keys or local Ollama models. No promo banners or transcript uploads."
          />
          <SettingsRow
            icon={<Lock size={20} />}
            title="Keys stay encrypted"
            description="Stored in your OS secure storage."
          />
        </div>
      </section>
    </div>
  );
};
