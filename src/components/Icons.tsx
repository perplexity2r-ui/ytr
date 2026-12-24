import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base = (props: IconProps) => ({
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  ...props,
});

export const HomeIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3.5 10.4 12 3.6l8.5 6.8V20a1 1 0 0 1-1 1h-5v-6.4h-5V21h-5a1 1 0 0 1-1-1z" />
  </svg>
);

export const GridIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3.2" y="3.2" width="7.6" height="7.6" rx="2.2" />
    <rect x="13.2" y="3.2" width="7.6" height="7.6" rx="2.2" />
    <rect x="3.2" y="13.2" width="7.6" height="7.6" rx="2.2" />
    <rect x="13.2" y="13.2" width="7.6" height="7.6" rx="2.2" />
  </svg>
);

export const CalendarIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3.4" y="5" width="17.2" height="15.6" rx="3" />
    <path d="M8 3.4v3.2M16 3.4v3.2M3.6 10.4h16.8" />
  </svg>
);

export const HeartIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 20.4s-7.6-4.6-7.6-9.7A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 7.6 3.3c0 5.1-7.6 9.7-7.6 9.7z" />
  </svg>
);

export const HeartFilledIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M12 20.9s-8-4.9-8-10.2a4.8 4.8 0 0 1 8-3.5 4.8 4.8 0 0 1 8 3.5c0 5.3-8 10.2-8 10.2z" />
  </svg>
);

export const UserIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8.2" r="3.9" />
    <path d="M4.6 20.4c.9-3.9 3.9-6 7.4-6s6.5 2.1 7.4 6" />
  </svg>
);

export const SearchIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="6.6" />
    <path d="m16 16 4.4 4.4" />
  </svg>
);

export const PlayIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M8.6 5.4a1 1 0 0 1 1.5-.86l8.2 5.6a1 1 0 0 1 0 1.72l-8.2 5.6a1 1 0 0 1-1.5-.86z" />
  </svg>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M14.5 5.5 8 12l6.5 6.5" />
  </svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M9.5 5.5 16 12l-6.5 6.5" />
  </svg>
);

export const ExternalIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M13.4 4.6H19v5.6M19 4.6l-7.6 7.6" />
    <path d="M18.4 14.2V18a2.4 2.4 0 0 1-2.4 2.4H6a2.4 2.4 0 0 1-2.4-2.4V8a2.4 2.4 0 0 1 2.4-2.4h3.8" />
  </svg>
);

export const ShareIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="17.4" cy="5.8" r="2.6" />
    <circle cx="6.2" cy="12" r="2.6" />
    <circle cx="17.4" cy="18.2" r="2.6" />
    <path d="m8.6 10.8 6.5-3.6M8.6 13.2l6.5 3.6" />
  </svg>
);

export const StarIcon = (p: IconProps) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />
  </svg>
);

export const CloseIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8" />
  </svg>
);

export const DownloadIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3.8v10.6M7.8 10.6 12 14.8l4.2-4.2" />
    <path d="M4.6 17.2v1.4a2 2 0 0 0 2 2h10.8a2 2 0 0 0 2-2v-1.4" />
  </svg>
);

export const CheckIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m4.8 12.6 4.7 4.6L19.4 6.8" />
  </svg>
);

export const ClockIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.4" />
    <path d="M12 7.4V12l3.2 2" />
  </svg>
);

export const SparkIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3.4l1.7 4.6 4.6 1.7-4.6 1.7L12 16l-1.7-4.6L5.7 9.7l4.6-1.7z" />
    <path d="M17.8 15.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
  </svg>
);

export const InfoIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.4" />
    <path d="M12 10.6v5.2M12 7.9v.2" />
  </svg>
);

export const TrashIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4.6 7.2h14.8M9.4 7.2V4.8h5.2v2.4M6.6 7.2l.9 12a1.6 1.6 0 0 0 1.6 1.5h5.8a1.6 1.6 0 0 0 1.6-1.5l.9-12" />
  </svg>
);

export const RefreshIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M20 12a8 8 0 1 1-2.6-5.9" />
    <path d="M20.2 4.2v4.4h-4.4" />
  </svg>
);

export const LogoIcon = (p: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" width={22} height={22} {...p}>
    <path
      d="M12 20.2s-7.4-4.5-7.4-9.6a4.4 4.4 0 0 1 7.4-3.2 4.4 4.4 0 0 1 7.4 3.2c0 5.1-7.4 9.6-7.4 9.6z"
      fill="currentColor"
      opacity="0.92"
    />
    <path d="M10.4 8.9v4.4l3.8-2.2z" fill="#12061a" />
  </svg>
);

export const BookmarkIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6.4 4.4h11.2v16.2L12 16.4l-5.6 4.2z" />
  </svg>
);

export const EyeIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2.8 12S6 6.4 12 6.4 21.2 12 21.2 12 18 17.6 12 17.6 2.8 12 2.8 12z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
);

export const Grid2Icon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3.4" y="4" width="7.6" height="16" rx="2.2" />
    <rect x="13" y="4" width="7.6" height="16" rx="2.2" />
  </svg>
);

export const Grid3Icon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="2.8" y="4" width="5.4" height="16" rx="1.9" />
    <rect x="9.3" y="4" width="5.4" height="16" rx="1.9" />
    <rect x="15.8" y="4" width="5.4" height="16" rx="1.9" />
  </svg>
);

export const Grid4Icon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="2.4" y="4" width="4" height="16" rx="1.6" />
    <rect x="7.5" y="4" width="4" height="16" rx="1.6" />
    <rect x="12.6" y="4" width="4" height="16" rx="1.6" />
    <rect x="17.7" y="4" width="4" height="16" rx="1.6" />
  </svg>
);

export const ListViewIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="4.4" width="4.4" height="6" rx="1.4" />
    <rect x="3" y="13.6" width="4.4" height="6" rx="1.4" />
    <path d="M10.4 6.2h10.2M10.4 9.6h7.6M10.4 15.4h10.2M10.4 18.8h7.6" />
  </svg>
);
