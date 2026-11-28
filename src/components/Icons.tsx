import type { ReactNode, SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconSidebar = (p: P) => <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9 4v16" /></Svg>;
export const IconFocus = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" /></Svg>;
export const IconZen = (p: P) => <Svg {...p}><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></Svg>;
export const IconFile = (p: P) => <Svg size={15} strokeWidth={1.7} {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></Svg>;
export const IconChevron = (p: P) => <Svg size={14} strokeWidth={2} className="chev" {...p}><path d="m6 9 6 6 6-6" /></Svg>;
export const IconChevronRight = (p: P) => <Svg size={15} strokeWidth={1.9} {...p}><path d="m9 6 6 6-6 6" /></Svg>;
export const IconPlus = (p: P) => <Svg size={16} {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const IconSearch = (p: P) => <Svg size={15} strokeWidth={1.9} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></Svg>;
export const IconFolder = (p: P) => <Svg size={16} {...p}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></Svg>;
export const IconCode = (p: P) => <Svg size={16} strokeWidth={2} {...p}><path d="m8 7-5 5 5 5M16 7l5 5-5 5" /></Svg>;
export const IconQuote = (p: P) => <Svg size={16} strokeWidth={2} {...p}><path d="M5 5v14M10 8h9M10 12h9M10 16h6" /></Svg>;

/* Slash menu icons */
export const IconText = () => <Svg><path d="M5 6h14M12 6v13" /></Svg>;
export const IconBullets = () => <Svg><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></Svg>;
export const IconNumbers = () => <Svg><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 5l1.5-1V9M3.5 14.5a1.5 1.5 0 1 1 2.6 1L3.5 19h3" /></Svg>;
export const IconTodo = () => <Svg><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12 2.5 2.5 4.5-5" /></Svg>;
export const IconQuoteBlock = () => <Svg><path d="M5 5v14M10 8h9M10 12h9M10 16h6" /></Svg>;
export const IconCodeBlock = () => <Svg><path d="m8 7-5 5 5 5M16 7l5 5-5 5" /></Svg>;
export const IconTable = () => <Svg><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></Svg>;
export const IconDivider = () => <Svg><path d="M4 12h16" /></Svg>;
export const IconInfo = (p: P) => <Svg size={17} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Svg>;
export const IconFolderOpen = (p: P) => <Svg size={15} {...p}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v1" /><path d="M3 7v10a2 2 0 0 0 2 2h12.5a2 2 0 0 0 1.9-1.4L21.5 12a1.5 1.5 0 0 0-1.4-2H7.6a2 2 0 0 0-1.9 1.4L3 19" /></Svg>;
export const IconExport = (p: P) => <Svg {...p}><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" /></Svg>;
export const IconLink = (p: P) => <Svg size={16} strokeWidth={2} {...p}><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></Svg>;
export const IconAlignLeft = (p: P) => <Svg size={16} strokeWidth={2} {...p}><path d="M4 6h16M4 12h10M4 18h14" /></Svg>;
export const IconAlignCenter = (p: P) => <Svg size={16} strokeWidth={2} {...p}><path d="M4 6h16M7 12h10M5 18h14" /></Svg>;
export const IconAlignRight = (p: P) => <Svg size={16} strokeWidth={2} {...p}><path d="M4 6h16M10 12h10M6 18h14" /></Svg>;
