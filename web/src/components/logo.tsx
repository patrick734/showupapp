import { SITE } from "@/config/site";

/** The Showup mark: a calendar (indigo) with a check mark cut into it, and its rings (emerald). Drawn on a 64 grid. */
export const INDIGO = "#818CF8";
export const EMERALD = "#34D399";
export const CUT = "#050607";
export const MARK: [string, string][] = [
  ["M10 16a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v32a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z", INDIGO],
  ["M10 22h44v3H10z", CUT],
  ["M19 4h6v12h-6z", CUT],
  ["M39 4h6v12h-6z", CUT],
  ["M20 5h4v10h-4z", EMERALD],
  ["M40 5h4v10h-4z", EMERALD],
  ["M21 38l4-4l5 5l11-11l4 4l-15 15z", CUT],
];

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(129,140,248,0.4))" } : undefined}>
      {MARK.map(([d, fill], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

/** The brand name as a logo, in indigo. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
