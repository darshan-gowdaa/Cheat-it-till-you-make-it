import React from 'react';

export const NativelyWordmark: React.FC<{
  height?: number;
  className?: string;
  style?: React.CSSProperties;
  starDot?: string;
}> = ({ height = 22, className = '', style }) => (
  <span
    className={`font-bold tracking-tight select-none whitespace-nowrap ${className}`}
    aria-label="Cheat it till you make it!"
    style={{
      fontSize: Math.max(12, Math.round(height * 0.65)),
      lineHeight: 1,
      letterSpacing: '-0.03em',
      ...style,
    }}
  >
    Cheat it till you make it!
  </span>
);

export default NativelyWordmark;
