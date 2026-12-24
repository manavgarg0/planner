// The looks you can pick in Settings. The styling itself lives in looks.css;
// this file only names the choices and describes their little preview pictures.
export interface StyleChoice {
  id: string; name: string; blurb: string;
  /** Colours for the preview tile. */
  art: { bg: string; side: string; card: string; edge: string; accent: string; line: string; radius: number; shadow?: string };
  /** A style that only exists in a dark version ignores the light/dark setting. */
  alwaysDark?: boolean;
}
export const STYLES: StyleChoice[] = [
  { id: 'classic', name: 'Classic', blurb: 'Clean and quiet',
    art: { bg: '#f6f6f4', side: '#ffffff', card: '#ffffff', edge: '1px solid #e5e5e0', accent: '#257de0', line: '#e2e2dd', radius: 5 } },
  { id: 'glass', name: 'Glass', blurb: 'Frosted panels on colour',
    art: { bg: 'linear-gradient(135deg,#cbbcff,#a6dcff 55%,#ffc6e0)', side: 'rgba(255,255,255,.55)', card: 'rgba(255,255,255,.62)', edge: '1px solid rgba(255,255,255,.9)', accent: 'linear-gradient(135deg,#7c5cff,#38a3ff)', line: 'rgba(60,60,120,.18)', radius: 8 } },
  { id: 'bold', name: 'Bold', blurb: 'Thick lines, loud colour',
    art: { bg: '#fff4d6', side: '#ffd23f', card: '#ffffff', edge: '2px solid #141414', accent: '#ff6fa3', line: '#141414', radius: 5, shadow: '2px 2px 0 #141414' } },
  { id: 'neon', name: 'Neon', blurb: 'Dark with a glow', alwaysDark: true,
    art: { bg: '#05050c', side: '#0d0e1c', card: '#0d0e1c', edge: '1px solid #2a2e63', accent: 'linear-gradient(90deg,#22e3ff,#a855f7,#ff4fd8)', line: '#2a2e63', radius: 5, shadow: '0 0 10px rgba(34,227,255,.35)' } },
  { id: 'paper', name: 'Paper', blurb: 'Warm, serif, editorial',
    art: { bg: '#f3eee3', side: '#f3eee3', card: '#fbf8f1', edge: '1px solid #cdbfa5', accent: '#a8472a', line: '#cdbfa5', radius: 1 } },
  { id: 'candy', name: 'Candy', blurb: 'Round, soft and playful',
    art: { bg: 'linear-gradient(160deg,#fde7ff,#e9efff 55%,#dffaf1)', side: '#ffffff', card: '#ffffff', edge: '1px solid #ece6fb', accent: 'linear-gradient(135deg,#f472b6,#8b5cf6)', line: '#e6defa', radius: 11, shadow: '0 4px 10px rgba(139,92,246,.18)' } },
];
export const LAYOUTS = [
  { id: 'sidebar', name: 'Sidebar', blurb: 'Menu down the left' },
  { id: 'top', name: 'Top bar', blurb: 'Menu across the top' },
  { id: 'dock', name: 'Dock', blurb: 'Floating icons at the bottom' },
] as const;
export const DENSITIES = [['comfortable', 'Comfortable'], ['compact', 'Compact']] as const;
