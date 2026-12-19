import React from 'react';

interface IconProps {
  size?: number;
}

const Base: React.FC<{ size?: number; children: React.ReactNode }> = ({ size = 18, children }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const Activity: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></Base>
);
export const AlertOctagon: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></Base>
);
export const AlertTriangle: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></Base>
);
export const ArrowLeftRight: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polyline points="17 2 21 6 17 10" /><line x1="3" y1="6" x2="21" y2="6" /><polyline points="7 22 3 18 7 14" /><line x1="21" y1="18" x2="3" y2="18" /></Base>
);
export const Award: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="12" cy="8" r="6" /><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" /></Base>
);
export const BarChart3: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></Base>
);
export const CheckCircle2: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></Base>
);
export const CheckSquare: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></Base>
);
export const Circle: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="12" cy="12" r="10" /></Base>
);
export const Compass: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></Base>
);
export const Copy: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Base>
);
export const Download: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></Base>
);
export const Eye: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></Base>
);
export const GraduationCap: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></Base>
);
export const Layers: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></Base>
);
export const MessageSquare: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Base>
);
export const Mic: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M19 10v1a7 7 0 0 1-14 0v-1" /><line x1="12" y1="18" x2="12" y2="22" /><line x1="8" y1="22" x2="16" y2="22" /></Base>
);
export const MicOff: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><line x1="1" y1="1" x2="23" y2="23" /><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" /><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" /><line x1="12" y1="19" x2="12" y2="23" /></Base>
);
export const Play: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polygon points="5 3 19 12 5 21 5 3" /></Base>
);
export const Plus: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></Base>
);
export const RotateCcw: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></Base>
);
export const RotateCw: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></Base>
);
export const Search: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></Base>
);
export const Share2: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></Base>
);
export const ShieldAlert: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></Base>
);
export const Square: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><rect x="3" y="3" width="18" height="18" rx="2" /></Base>
);
export const Stethoscope: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" /><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" /><circle cx="20" cy="10" r="2" /></Base>
);
export const Trash2: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></Base>
);
export const Volume2: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /></Base>
);
export const VolumeX: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></Base>
);
export const Sparkles: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" /></Base>
);
export const Zap: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></Base>
);
export const StopCircle: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="12" cy="12" r="10" /><rect x="9" y="9" width="6" height="6" /></Base>
);
export const ZoomIn: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" /></Base>
);
export const ZoomOut: React.FC<IconProps> = ({ size }) => (
  <Base size={size}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="8" y1="11" x2="14" y2="11" /></Base>
);
