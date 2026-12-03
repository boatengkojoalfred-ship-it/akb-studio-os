import React from 'react';

// Reusable SVG props
export interface IconProps {
  className?: string;
  style?: React.CSSProperties;
}

// 1. Gmail: Crisp multi-color official Google M envelope
export const GmailIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <path fill="#4285F4" d="M45 16.2v21.3c0 2.5-2 4.5-4.5 4.5h-7.5V23.4L45 16.2z" />
    <path fill="#34A853" d="M3 16.2v21.3c0 2.5 2 4.5 4.5 4.5H15V23.4L3 16.2z" />
    <path fill="#EA4335" d="M33 12.6l-9 6.8-9-6.8V42h18V12.6z" />
    <path fill="#FBBC05" d="M40.5 6H7.5C5 6 3 8 3 10.5v5.7l21 15.8 21-15.8v-5.7C45 8 43 6 40.5 6z" />
    <path fill="#EA4335" d="M40.5 6H33v13.5l12-9V10.5C45 8 43 6 40.5 6z" />
    <path fill="#C5221F" d="M7.5 6H15v13.5L3 10.5V10.5C3 8 5 6 7.5 6z" />
  </svg>
);

// 2. WhatsApp: Official vibrant green circle + white speech bubble & phone handset
export const WhatsAppIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <circle cx="24" cy="24" r="22" fill="#25D366" />
    <path
      fill="#FFFFFF"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M34.5 29.3c-.5-.3-3-1.5-3.5-1.7-.5-.2-.8-.3-1.1.3-.4.5-1.3 1.7-1.6 2-.3.3-.6.4-1.1.1-.5-.3-2.2-.8-4.1-2.5-1.5-1.4-2.6-3.1-2.9-3.6-.3-.5 0-.8.2-1.1.2-.2.5-.6.8-.9.3-.3.3-.5.5-.9.2-.3.1-.7 0-.9-.1-.3-1.1-2.7-1.5-3.8-.4-1-.8-.9-1.1-.9h-1c-.3 0-.9.1-1.4.6-.5.5-1.8 1.8-1.8 4.3s1.8 5 2.1 5.4c.3.4 3.6 5.5 8.7 7.7 1.2.5 2.2.8 2.9 1 1.2.4 2.3.3 3.2.2 1-.2 3-1.2 3.4-2.4.4-1.2.4-2.2.3-2.4-.1-.2-.5-.3-1-.5z"
    />
  </svg>
);

// 3. Instagram: Official vibrant multi-stop linear gradient + camera lens
export const InstagramIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <radialGradient id="instaRadial" cx="15%" cy="105%" r="115%">
        <stop offset="0%" stopColor="#FFD600" />
        <stop offset="50%" stopColor="#FF0100" />
        <stop offset="100%" stopColor="#D800B9" />
      </radialGradient>
      <linearGradient id="instaLinear" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#FFD600" />
        <stop offset="50%" stopColor="#E91E63" />
        <stop offset="100%" stopColor="#9C27B0" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="12" fill="url(#instaLinear)" />
    <rect width="44" height="44" x="2" y="2" rx="12" fill="url(#instaRadial)" opacity="0.8" />
    <rect x="11" y="11" width="26" height="26" rx="8" stroke="#FFFFFF" strokeWidth="3" fill="none" />
    <circle cx="24" cy="24" r="6.5" stroke="#FFFFFF" strokeWidth="3" fill="none" />
    <circle cx="31.5" cy="16.5" r="1.8" fill="#FFFFFF" />
  </svg>
);

// 4. Facebook / Meta Business Suite: Official Meta / Facebook gradient blue badge
export const MetaBusinessIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="metaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#0081FB" />
        <stop offset="100%" stopColor="#0064E0" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#metaGrad)" />
    <path
      fill="#FFFFFF"
      d="M31.2 16.5c-2.3 0-4.3 1.2-5.2 3.1-.9-1.9-2.9-3.1-5.2-3.1-4 0-7.3 3.4-7.3 7.8 0 4.6 3.6 8.2 7.7 8.2 2.7 0 4.3-1.4 5.3-3 1 1.6 2.6 3 5.3 3 4.1 0 7.7-3.6 7.7-8.2 0-4.4-3.3-7.8-7.5-7.8zm-10.4 12.9c-2.4 0-4.6-2.2-4.6-5.1 0-2.8 2.1-5 4.6-5 2.1 0 3.7 1.6 4.3 3.8-.5 1.7-1.9 6.3-4.3 6.3zm10.4 0c-2.4 0-3.8-4.6-4.3-6.3.6-2.2 2.2-3.8 4.3-3.8 2.5 0 4.6 2.2 4.6 5 0 2.9-2.2 5.1-4.6 5.1z"
    />
  </svg>
);

export const FacebookIcon = MetaBusinessIcon;

// Messenger: Official vibrant blue-purple gradient circle with white lightning bolt
export const MessengerIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="msgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#00B2FE" />
        <stop offset="50%" stopColor="#006AFF" />
        <stop offset="100%" stopColor="#A033FF" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#msgGrad)" />
    <path
      fill="#FFFFFF"
      d="M24 10C16.3 10 10 15.8 10 23c0 4.1 2.1 7.8 5.4 10.1v5.1l4.9-2.7c1.2.3 2.4.5 3.7.5 7.7 0 14-5.8 14-13S31.7 10 24 10zm1.4 17.5l-3.6-3.8-7 3.8 7.7-8.2 3.7 3.8 6.9-3.8-7.7 8.2z"
    />
  </svg>
);

// X (Twitter): Official solid black rounded badge with crisp white X
export const XIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <rect width="44" height="44" x="2" y="2" rx="11" fill="#000000" />
    <path
      fill="#FFFFFF"
      d="M28.4 13h4.1L23.5 23.3 34 37h-8.2l-6.4-8.4L12 37H7.9l9.6-11L7.5 13h8.4l5.8 7.7L28.4 13zm-1.4 21.5h2.3L14.7 15.3h-2.4l14.7 19.2z"
    />
  </svg>
);

// 5. TikTok: Official vibrant TikTok chromatic note logo
export const TikTokIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <rect width="44" height="44" x="2" y="2" rx="11" fill="#000000" />
    {/* Cyan layer */}
    <path
      fill="#00F2FE"
      d="M32.8 17.5c-2.4-.2-4.5-1.5-5.6-3.4V29c0 4.3-3.5 7.8-7.8 7.8-2.6 0-4.9-1.3-6.2-3.2 1 .5 2.2.8 3.5.8 4.3 0 7.8-3.5 7.8-7.8V11.2h4.5c.6 3 3 5.3 6 5.7l-2.2.6z"
      opacity="0.9"
    />
    {/* Red/Magenta layer */}
    <path
      fill="#FE2C55"
      d="M34.8 18.5c-2.4-.2-4.5-1.5-5.6-3.4V30c0 4.3-3.5 7.8-7.8 7.8-3.6 0-6.6-2.4-7.5-5.8 1.2 2.3 3.6 3.8 6.4 3.8 4.3 0 7.8-3.5 7.8-7.8V12.2h4.5c.6 3 3 5.3 6 5.7l-3.8.6z"
      opacity="0.9"
    />
    {/* White base */}
    <path
      fill="#FFFFFF"
      d="M33.8 18c-2.4-.2-4.5-1.5-5.6-3.4V29.5c0 4.3-3.5 7.8-7.8 7.8-4.3 0-7.8-3.5-7.8-7.8 0-4.3 3.5-7.8 7.8-7.8.6 0 1.2.1 1.8.2v4.4c-.6-.3-1.2-.4-1.8-.4-1.9 0-3.4 1.5-3.4 3.4s1.5 3.4 3.4 3.4 3.4-1.5 3.4-3.4V11.7h4.5c.6 3 3 5.3 6 5.7v.6z"
    />
  </svg>
);

// 6. Telegram: Official blue circle + crisp white paper airplane
export const TelegramIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="tgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#2AABEE" />
        <stop offset="100%" stopColor="#229ED9" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#tgGrad)" />
    <path
      fill="#FFFFFF"
      d="M11.5 23.3l23-9.5c1.1-.4 2 .3 1.7 1.8l-3.9 18.5c-.3 1.3-1.1 1.6-2.2 1l-6-4.4-2.9 2.8c-.3.3-.6.6-1.2.6l.4-6.2 11.3-10.2c.5-.4-.1-.7-.7-.3l-14 8.8-6-1.9c-1.3-.4-1.3-1.3.5-2z"
    />
  </svg>
);

// 7. Snapchat: Official bright yellow + white ghost silhouette
export const SnapchatIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <rect width="44" height="44" x="2" y="2" rx="11" fill="#FFFC00" />
    <path
      fill="#FFFFFF"
      stroke="#000000"
      strokeWidth="2"
      strokeLinejoin="round"
      d="M24 10c-5.5 0-9 4.2-9 9.3 0 2.2.8 4.2 1.3 5.4.2.4.1.8-.2 1.1-.6.7-1.8 1.3-3.1 1.5-.7.1-1 .7-.7 1.3.5 1 2.3 2 4.4 1.8.4 0 .8.3.9.7.2 1.1.8 2 2.1 2.3 1.3.3 2.5-.2 3.6-.8.4-.2.8-.2 1.2 0 1 .6 2.3 1.1 3.6.8 1.3-.3 1.9-1.2 2.1-2.3.1-.4.5-.7.9-.7 2.1.2 3.9-.8 4.4-1.8.3-.6 0-1.2-.7-1.3-1.3-.2-2.5-.8-3.1-1.5-.3-.3-.4-.7-.2-1.1.5-1.2 1.3-3.2 1.3-5.4 0-5.1-3.5-9.3-9-9.3z"
    />
  </svg>
);

// 8. Canva: Official teal-to-purple gradient circle with script C
export const CanvaIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="canvaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#00C4CC" />
        <stop offset="50%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#7D2AE8" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#canvaGrad)" />
    <path
      fill="#FFFFFF"
      d="M27.5 13.5c-4.2 0-7.8 2.2-9.6 5.8-1.2 2.4-1.4 5.2-.6 7.9 1 3.5 3.8 6.3 7.5 6.8 2.5.3 5-.4 6.9-1.9.8-.6 1.1-1.6.6-2.4-.5-.8-1.5-.9-2.3-.4-1.4 1-3.2 1.5-5 .1-2.6-2-3-5.4-1-7.8 1.4-1.7 3.5-2.7 5.7-2.6 1.8.1 3.4.8 4.6 2 .7.7 1.8.7 2.5-.1.7-.7.6-1.9-.2-2.6-2.3-2.3-5.6-3.7-9.1-3.7z"
    />
  </svg>
);

// 9. Pinterest: Official crimson red circle with white script 'P'
export const PinterestIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <circle cx="24" cy="24" r="22" fill="#BD081C" />
    <path
      fill="#FFFFFF"
      d="M24 10C16.3 10 10 16.3 10 24c0 5.9 3.7 10.9 8.9 12.9-.1-1.1-.2-2.8 0-4 .2-1.1 1.5-6.4 1.5-6.4s-.4-.8-.4-1.9c0-1.8 1-3.1 2.3-3.1 1.1 0 1.6.8 1.6 1.8 0 1.1-.7 2.8-1.1 4.3-.3 1.3.6 2.3 1.9 2.3 2.3 0 4-2.4 4-5.9 0-3.1-2.2-5.3-5.4-5.3-3.7 0-5.8 2.8-5.8 5.6 0 1.1.4 2.3 1 3 .1.1.1.3.1.4-.1.4-.3 1.3-.4 1.5-.1.2-.2.3-.5.2-1.9-.9-3.1-3.7-3.1-5.9 0-4.8 3.5-9.3 10.1-9.3 5.4 0 9.5 3.8 9.5 8.9 0 5.3-3.4 9.6-8 9.6-1.6 0-3.1-.8-3.6-1.8l-1 3.7c-.4 1.4-1.4 3.1-2.1 4.2 1.4.4 2.9.7 4.5.7 7.7 0 14-6.3 14-14C38 16.3 31.7 10 24 10z"
    />
  </svg>
);

// 10. Google Flow: Official multi-color 4-point sparkle flow icon
export const GoogleFlowIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <rect width="44" height="44" x="2" y="2" rx="11" fill="#0F172A" />
    <defs>
      <linearGradient id="flowGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4285F4" />
        <stop offset="50%" stopColor="#9B72CB" />
        <stop offset="100%" stopColor="#D96570" />
      </linearGradient>
      <linearGradient id="flowGrad2" x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FBBC05" />
        <stop offset="50%" stopColor="#34A853" />
        <stop offset="100%" stopColor="#4285F4" />
      </linearGradient>
    </defs>
    <path
      fill="url(#flowGrad1)"
      d="M24 6c1 8 8 15 16 16-8 1-15 8-16 16-1-8-8-15-16-16 8-1 15-8 16-16z"
    />
    <path
      fill="url(#flowGrad2)"
      opacity="0.8"
      d="M34 26c.6 4.4 4.4 8.2 8.8 8.8-4.4.6-8.2 4.4-8.8 8.8-.6-4.4-4.4-8.2-8.8-8.8 4.4-.6 8.2-4.4 8.8-8.8z"
    />
  </svg>
);

// 11. xTool Creative Space: Official vibrant orange gear/laser 'X' logo
export const XToolIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="xtoolGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF7A00" />
        <stop offset="100%" stopColor="#FF4D00" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#xtoolGrad)" />
    <path
      fill="#FFFFFF"
      d="M14.5 13h5.2l4.3 6.6 4.3-6.6h5.2l-6.8 9.9 7.3 12.1h-5.4l-4.6-8-4.6 8h-5.4l7.3-12.1-6.8-9.9z"
    />
    <circle cx="24" cy="24" r="2.5" fill="#FF7A00" />
  </svg>
);

// 12. Offline PDF Suite: Official Adobe / PDF crisp red document badge
export const PdfSuiteIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="pdfGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF2E36" />
        <stop offset="100%" stopColor="#C9141D" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#pdfGrad)" />
    <path
      fill="#FFFFFF"
      d="M13 14c0-1.1.9-2 2-2h12l8 8v14c0 1.1-.9 2-2 2H15c-1.1 0-2-.9-2-2V14z"
      opacity="0.2"
    />
    <path
      fill="#FFFFFF"
      d="M21.2 24.5c.3-1.2.9-3.2 1.4-4.8.3-.9.9-1.2 1.4-.7.6.6.6 1.8.4 3-.3 1.8-1 4.2-1.8 6.2 1.1 1.7 2.6 3.1 4.1 3.8 1.1.5 1.7.9 1.6 1.5-.2.9-1.4 1.1-2.4.6-2.1-1-4.2-3.2-5.7-5.8-1.5.8-3.4 1.5-4.8 1.9-1.3.4-2.1.2-2.3-.4-.3-.8.4-1.8 1.7-2.3 1.8-.7 4.2-1.8 6.5-3zm-1.8 4.7c-1.3.4-2.6.9-3.4 1.4-.2.1-.3.3-.2.4.1.1.4.1.8-.1.7-.3 1.7-.9 2.8-1.7zm3.1-6c-.2.8-.5 1.9-.8 2.9 1.1-.8 1.5-1.9 1.5-2.5 0-.4-.3-.6-.7-.4z"
    />
    <rect x="14" y="36" width="20" height="3" rx="1.5" fill="#FFFFFF" />
  </svg>
);

// 13. Postiz: Official social scheduler violet/purple gradient paper envelope
export const PostizIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="postizGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#818CF8" />
        <stop offset="100%" stopColor="#4F46E5" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#postizGrad)" />
    <path
      fill="#FFFFFF"
      d="M12 16c0-1.1.9-2 2-2h20c1.1 0 2 .9 2 2v16c0 1.1-.9 2-2 2H14c-1.1 0-2-.9-2-2V16zm12 9.5l10-7.5H14l10 7.5zm10 4.5V20l-9.4 7c-.4.3-.9.3-1.3 0L14 20v10h20z"
    />
    <circle cx="34" cy="14" r="3" fill="#34D399" />
  </svg>
);

// 14. OpenWhispr: Official OpenAI Whisper / audio wave emerald circular logo
export const OpenWhisprIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="whisprGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#34D399" />
        <stop offset="100%" stopColor="#059669" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#whisprGrad)" />
    <circle cx="24" cy="24" r="4.5" fill="#FFFFFF" />
    <path
      stroke="#FFFFFF"
      strokeWidth="2.8"
      strokeLinecap="round"
      d="M16 20v8M12 22v4M20 16v16M28 16v16M32 20v8M36 22v4"
    />
  </svg>
);

// 15. AppFlowy: Official AppFlowy origami / layered polygon workflow logo
export const AppFlowyIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="flowyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#00B4D8" />
        <stop offset="50%" stopColor="#0077B6" />
        <stop offset="100%" stopColor="#7B2CBF" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#flowyGrad)" />
    <path
      fill="#FFFFFF"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M24 11l11 6.5v13L24 37l-11-6.5v-13L24 11zm0 3.8l-8 4.7 8 4.7 8-4.7-8-4.7zm-9 7.2v8.5l8 4.7v-8.5l-8-4.7zm18 0l-8 4.7v8.5l8-4.7v-8.5z"
    />
  </svg>
);

// 16. NocoDB: Official NocoDB crimson-red/orange database cylinder & lightning logo
export const NocoDbIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="nocoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF416C" />
        <stop offset="100%" stopColor="#FF4B2B" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#nocoGrad)" />
    <path
      fill="#FFFFFF"
      d="M24 12c-6.6 0-12 1.8-12 4v4c0 2.2 5.4 4 12 4s12-1.8 12-4v-4c0-2.2-5.4-4-12-4zm0 10c-6.6 0-12 1.8-12 4v4c0 2.2 5.4 4 12 4s12-1.8 12-4v-4c0-2.2-5.4-4-12-4z"
      opacity="0.8"
    />
    <path
      fill="#FFFFFF"
      d="M26 15l-6 10h5l-3 9 8-12h-5l4-7h-3z"
    />
  </svg>
);

// 17. SeedVR2: Official AI video/photo neural upscaler purple badge
export const SeedVR2Icon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="seedGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#A855F7" />
        <stop offset="100%" stopColor="#6366F1" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#seedGrad)" />
    <circle cx="24" cy="24" r="8" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="3 3" />
    <path
      fill="#FFFFFF"
      d="M24 12l2.5 5.5L32 20l-5.5 2.5L24 28l-2.5-5.5L16 20l5.5-2.5L24 12z"
    />
    <circle cx="24" cy="24" r="3" fill="#38BDF8" />
  </svg>
);

// 18. VoiceStudio: Studio audio wave & mic logo
export const VoiceStudioIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="voiceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#voiceGrad)" />
    <rect x="20" y="13" width="8" height="15" rx="4" fill="#FFFFFF" />
    <path
      stroke="#FFFFFF"
      strokeWidth="2.5"
      strokeLinecap="round"
      d="M15 22c0 5 4 9 9 9s9-4 9-9M24 31v6M19 37h10"
    />
  </svg>
);

// 19.5 Studio Sheets: Spreadsheet icon — emerald gradient grid
export const StudioSheetsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="sheetsGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#34D399" />
        <stop offset="100%" stopColor="#059669" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#sheetsGrad)" />
    {/* Grid lines */}
    <line x1="10" y1="18" x2="38" y2="18" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.6" />
    <line x1="10" y1="27" x2="38" y2="27" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.6" />
    <line x1="10" y1="36" x2="38" y2="36" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.6" />
    <line x1="22" y1="11" x2="22" y2="38" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.6" />
    {/* SUM formula bar */}
    <rect x="10" y="11" width="28" height="6" rx="2" fill="#FFFFFF" fillOpacity="0.3" />
    <text x="12" y="17" fill="#FFFFFF" fontSize="5" fontFamily="monospace" fontWeight="bold">=SUM(A1:B3)</text>
    {/* Data cells */}
    <rect x="23" y="19" width="7" height="7" rx="1" fill="#FFFFFF" fillOpacity="0.25" />
    <rect x="10" y="28" width="7" height="7" rx="1" fill="#FFFFFF" fillOpacity="0.25" />
    <rect x="31" y="28" width="7" height="7" rx="1" fill="#FFFFFF" fillOpacity="0.4" />
  </svg>
);

// 20. OpenSourceHub: Crisp isometric cube modular hub
export const OpenSourceHubIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', style }) => (
  <svg className={className} style={style} viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="hubGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#06B6D4" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" x="2" y="2" rx="11" fill="url(#hubGrad)" />
    <path
      fill="#FFFFFF"
      d="M24 12l10 5.8v11.6L24 35.2 14 29.4V17.8L24 12zm0 3.2l-6.8 3.9L24 23l6.8-3.9L24 15.2zm8 6.5l-6.8 3.9v7.8l6.8-3.9v-7.8zm-9.2 11.7v-7.8L16 21.7v7.8l6.8 3.9z"
    />
  </svg>
);
