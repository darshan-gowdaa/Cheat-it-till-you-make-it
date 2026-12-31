import React from 'react';
import { SettingsRow } from '../../src/components/settings/SettingsRow';

export const AutoAnswerModelCard: React.FC<{ icon: React.ReactNode }> = ({ icon }) => (
  <SettingsRow
    icon={icon}
    title="Local Auto Answer Decider"
    description="Runs locally with fast question heuristics and your configured AI provider. No model downloads or transcript uploads."
    control={
      <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
        Local · Free
      </span>
    }
  />
);
