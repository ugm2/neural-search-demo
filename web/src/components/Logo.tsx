import { useId } from "react";

interface LogoProps {
  size?: number;
  // idle: a slow pulse; active: signals race through the network (while searching)
  mode?: "still" | "idle" | "active";
  className?: string;
}

// Input layer, hidden layer, and the match the signal arrives at
const INPUTS = [
  [37, 43],
  [37, 65],
];
const HIDDEN = [
  [54, 33],
  [54, 54],
  [54, 75],
];
const MATCH = [71, 54];

const FIRST_EDGES = INPUTS.flatMap((a) => HIDDEN.map((b) => [a, b]));
const SECOND_EDGES = HIDDEN.map((a) => [a, MATCH]);

export function Logo({ size = 40, mode = "idle", className = "" }: LogoProps) {
  const id = useId().replace(/:/g, "");
  const edge = ([a, b]: number[][], i: number, layer: number) => (
    <g key={`${layer}-${i}`}>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="ns-edge" />
      <line
        x1={a[0]}
        y1={a[1]}
        x2={b[0]}
        y2={b[1]}
        pathLength={1}
        className={`ns-pulse ns-pulse-${layer}`}
        style={{ animationDelay: `${(i % 3) * 0.08 + layer * 0.55}s` }}
        stroke={`url(#${id}-pulse)`}
      />
    </g>
  );

  return (
    <svg
      viewBox="0 0 128 128"
      width={size}
      height={size}
      className={`ns-logo ns-logo-${mode} ${className}`}
      role="img"
      aria-label="Neural Search"
    >
      <defs>
        <linearGradient
          id={`${id}-ring`}
          x1="16"
          y1="14"
          x2="112"
          y2="114"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="0.55" stopColor="#818cf8" />
          <stop offset="1" stopColor="#c084fc" />
        </linearGradient>
        <linearGradient id={`${id}-pulse`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#67e8f9" />
          <stop offset="1" stopColor="#f0abfc" />
        </linearGradient>
        <radialGradient id={`${id}-glass`} cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor="#818cf8" stopOpacity="0.32" />
          <stop offset="1" stopColor="#0b1020" stopOpacity="0.9" />
        </radialGradient>
        <filter id={`${id}-glow`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="128" height="128" rx="30" fill="#070a13" />
      <line
        x1="80"
        y1="80"
        x2="104"
        y2="104"
        stroke={`url(#${id}-ring)`}
        strokeWidth="13"
        strokeLinecap="round"
      />
      <circle
        cx="54"
        cy="54"
        r="33"
        fill={`url(#${id}-glass)`}
        stroke={`url(#${id}-ring)`}
        strokeWidth="8"
        className="ns-ring"
      />
      {FIRST_EDGES.map((e, i) => edge(e, i, 0))}
      {SECOND_EDGES.map((e, i) => edge(e, i, 1))}
      {[...INPUTS, ...HIDDEN].map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="4.2"
          className={`ns-node ns-node-${i < 2 ? 0 : 1}`}
          style={{ transformOrigin: `${x}px ${y}px` }}
        />
      ))}
      <circle
        cx={MATCH[0]}
        cy={MATCH[1]}
        r="5.6"
        className="ns-match"
        filter={`url(#${id}-glow)`}
        style={{ transformOrigin: `${MATCH[0]}px ${MATCH[1]}px` }}
      />
    </svg>
  );
}
