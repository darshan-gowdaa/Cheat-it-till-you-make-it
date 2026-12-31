import React from 'react';

/**
 * DG monogram logomark inscribed in a circle.
 * Inherits `color` (currentColor) and scales cleanly via `size` / `className`.
 */
export const NativelyLogoMark: React.FC<{
    size?: number;
    className?: string;
}> = ({ size = 18, className = '' }) => (
    <svg
        width={size}
        height={size}
        viewBox="106 106 812 812"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
    >
        <path
            fill="currentColor"
            fillRule="evenodd"
            d="M512 106 A406 406 0 1 1 512 918 A406 406 0 1 1 512 106 Z M512 181 A331 331 0 1 0 512 843 A331 331 0 1 0 512 181 Z"
        />
        <text
            x="512"
            y="536"
            textAnchor="middle"
            dominantBaseline="central"
            fill="currentColor"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="800"
            fontSize="390"
        >
            DG
        </text>
    </svg>
);
