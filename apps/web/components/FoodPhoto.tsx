"use client";

import { useId } from "react";

type Scene = "pizza" | "knots" | "bread" | "wings" | "salad" | "soda" | "water";

type Look = {
  scene: Scene;
  bg0: string;
  bg1: string;
  accent: string;
  extra: string;
};

const LOOKS: Record<string, Look> = {
  cheese: { scene: "pizza", bg0: "#f6efe6", bg1: "#e7d3bb", accent: "#f4e3a1", extra: "#fff8dc" },
  pepperoni: { scene: "pizza", bg0: "#f8eee8", bg1: "#e7cbb8", accent: "#d21f1a", extra: "#f0c14a" },
  sausage: { scene: "pizza", bg0: "#f7efe4", bg1: "#e4d0b4", accent: "#8a4b28", extra: "#3e8f45" },
  garden: { scene: "pizza", bg0: "#f3f6ee", bg1: "#d5e2c8", accent: "#2f8f45", extra: "#d64532" },
  margherita: { scene: "pizza", bg0: "#f7f3ea", bg1: "#e6dcc4", accent: "#2f8a46", extra: "#f7f1df" },
  meat: { scene: "pizza", bg0: "#f6ebe4", bg1: "#e4c8b4", accent: "#a32018", extra: "#6b3a22" },
  hawaiian: { scene: "pizza", bg0: "#fbf6ea", bg1: "#f0ddb0", accent: "#f0c43a", extra: "#e07a8a" },
  white: { scene: "pizza", bg0: "#f7f4ee", bg1: "#e6e0d4", accent: "#f7f3e8", extra: "#d9c27a" },
  "bbq-chicken": { scene: "pizza", bg0: "#f8efe6", bg1: "#e7cbb0", accent: "#c45a1a", extra: "#f2e2c4" },
  mushroom: { scene: "pizza", bg0: "#f4efe8", bg1: "#ddd0c0", accent: "#c4a574", extra: "#8d6a45" },
  "side-knots": { scene: "knots", bg0: "#f8f1e4", bg1: "#efd7a8", accent: "#e2b15a", extra: "#f6e7b2" },
  "side-bread": { scene: "bread", bg0: "#fbf6ec", bg1: "#f0ddb4", accent: "#f2d56b", extra: "#e7b34a" },
  "side-wings": { scene: "wings", bg0: "#fdeee6", bg1: "#f0c7aa", accent: "#e25822", extra: "#f6d7a2" },
  "side-salad": { scene: "salad", bg0: "#eef6ea", bg1: "#cfe3c4", accent: "#3c9a45", extra: "#e24b3b" },
  "drink-soda": { scene: "soda", bg0: "#eef3f8", bg1: "#d5e2f0", accent: "#c81e1e", extra: "#f4f7fb" },
  "drink-water": { scene: "water", bg0: "#eef6fb", bg1: "#d3e7f4", accent: "#7ec8ea", extra: "#f7fbfe" },
};

const TOPPINGS: Record<string, Array<[number, number, number]>> = {
  cheese: [
    [132, 112, 9],
    [176, 108, 7],
    [154, 146, 8],
    [196, 140, 6],
  ],
  pepperoni: [
    [124, 104, 13],
    [168, 96, 12],
    [206, 118, 13],
    [118, 142, 12],
    [160, 138, 14],
    [198, 156, 12],
    [146, 168, 11],
  ],
  sausage: [
    [126, 108, 11],
    [170, 100, 10],
    [204, 126, 12],
    [140, 150, 11],
    [186, 156, 10],
  ],
  garden: [
    [128, 104, 10],
    [176, 98, 9],
    [208, 128, 10],
    [122, 146, 9],
    [164, 150, 11],
    [196, 164, 8],
  ],
  margherita: [
    [134, 112, 8],
    [178, 108, 7],
    [150, 148, 8],
    [198, 146, 7],
  ],
  meat: [
    [122, 106, 12],
    [164, 98, 11],
    [202, 122, 12],
    [132, 148, 11],
    [174, 146, 13],
    [196, 168, 10],
  ],
  hawaiian: [
    [128, 108, 11],
    [172, 100, 10],
    [204, 130, 11],
    [136, 152, 10],
    [180, 158, 12],
  ],
  white: [
    [140, 116, 8],
    [184, 112, 7],
    [158, 150, 8],
  ],
  "bbq-chicken": [
    [130, 108, 11],
    [174, 102, 10],
    [204, 132, 11],
    [138, 150, 10],
    [182, 156, 12],
  ],
  mushroom: [
    [126, 108, 12],
    [168, 100, 11],
    [204, 128, 12],
    [136, 150, 11],
    [184, 158, 12],
  ],
};

export function FoodPhoto({ itemId }: { itemId: string }) {
  const uid = useId().replace(/:/g, "");
  const look = LOOKS[itemId] ?? LOOKS.cheese;
  const bg = `bg-${uid}`;
  const shine = `shine-${uid}`;

  return (
    <svg viewBox="0 0 320 240" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={look.bg0} />
          <stop offset="1" stopColor={look.bg1} />
        </linearGradient>
        <radialGradient id={shine} cx="32%" cy="24%" r="70%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="240" fill={`url(#${bg})`} />
      {look.scene === "pizza" ? <Pizza look={look} marks={TOPPINGS[itemId] ?? TOPPINGS.cheese} /> : null}
      {look.scene === "knots" ? <Knots look={look} /> : null}
      {look.scene === "bread" ? <Bread look={look} /> : null}
      {look.scene === "wings" ? <Wings look={look} /> : null}
      {look.scene === "salad" ? <Salad look={look} /> : null}
      {look.scene === "soda" ? <Soda look={look} /> : null}
      {look.scene === "water" ? <Bottle look={look} /> : null}
      <rect width="320" height="240" fill={`url(#${shine})`} />
    </svg>
  );
}

function Pizza({ look, marks }: { look: Look; marks: Array<[number, number, number]> }) {
  return (
    <g>
      <ellipse cx="160" cy="196" rx="92" ry="14" fill="#000000" opacity="0.12" />
      <circle cx="160" cy="122" r="86" fill="#e0a85a" />
      <circle cx="160" cy="122" r="74" fill="#c4472d" />
      <circle cx="160" cy="122" r="68" fill="#f6e7a8" />
      {marks.map(([x, y, r], index) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={r}
          fill={index % 2 === 0 ? look.accent : look.extra}
        />
      ))}
      <ellipse cx="132" cy="96" rx="28" ry="12" fill="#ffffff" opacity="0.28" />
    </g>
  );
}

function Knots({ look }: { look: Look }) {
  const knots = [
    [96, 118, -18],
    [150, 104, 12],
    [206, 116, -8],
    [112, 162, 20],
    [168, 156, -14],
    [220, 158, 16],
  ];
  return (
    <g>
      <ellipse cx="160" cy="196" rx="100" ry="14" fill="#000000" opacity="0.1" />
      {knots.map(([x, y, rotate]) => (
        <g key={`${x}-${y}`} transform={`rotate(${rotate} ${x} ${y})`}>
          <rect x={x - 28} y={y - 14} width="56" height="28" rx="14" fill={look.accent} />
          <rect x={x - 18} y={y - 8} width="36" height="10" rx="5" fill={look.extra} />
        </g>
      ))}
    </g>
  );
}

function Bread({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="188" rx="108" ry="14" fill="#000000" opacity="0.1" />
      <rect x="58" y="78" width="204" height="96" rx="18" fill="#e7b15a" />
      <rect x="70" y="90" width="180" height="72" rx="14" fill={look.accent} />
      <path d="M86 108h148M86 126h132M86 144h110" stroke={look.extra} strokeWidth="8" strokeLinecap="round" />
    </g>
  );
}

function Wings({ look }: { look: Look }) {
  const wings = [
    [108, 128, -28],
    [160, 112, 6],
    [214, 132, 24],
  ];
  return (
    <g>
      <ellipse cx="160" cy="196" rx="96" ry="14" fill="#000000" opacity="0.1" />
      {wings.map(([x, y, rotate]) => (
        <g key={`${x}-${y}`} transform={`rotate(${rotate} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx="34" ry="18" fill={look.accent} />
          <ellipse cx={x + 18} cy={y + 6} rx="12" ry="8" fill={look.extra} />
        </g>
      ))}
    </g>
  );
}

function Salad({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="168" rx="92" ry="28" fill="#f7f4ee" />
      <ellipse cx="160" cy="156" rx="78" ry="22" fill="#dfe6d4" />
      <circle cx="132" cy="124" r="28" fill={look.accent} />
      <circle cx="168" cy="112" r="32" fill="#67b85a" />
      <circle cx="198" cy="130" r="24" fill="#8dca63" />
      <circle cx="150" cy="142" r="8" fill={look.extra} />
      <circle cx="186" cy="146" r="6" fill="#f2d15a" />
    </g>
  );
}

function Soda({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="198" rx="54" ry="12" fill="#000000" opacity="0.12" />
      <path d="M112 78h96l-14 120H126z" fill={look.extra} />
      <path d="M118 96h84l-10 90H128z" fill={look.accent} />
      <rect x="150" y="46" width="8" height="48" rx="4" fill="#d7dde6" />
      <circle cx="168" cy="52" r="16" fill="#f4f7fb" stroke="#d7dde6" />
    </g>
  );
}

function Bottle({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="200" rx="40" ry="10" fill="#000000" opacity="0.1" />
      <rect x="138" y="40" width="44" height="28" rx="8" fill="#d5e7f5" />
      <path d="M132 78h56l16 28v82a16 16 0 0 1-16 16h-56a16 16 0 0 1-16-16v-82z" fill={look.extra} />
      <path d="M140 108h52l8 16v58a10 10 0 0 1-10 10h-48a10 10 0 0 1-10-10v-58z" fill={look.accent} opacity="0.85" />
      <rect x="146" y="128" width="36" height="22" rx="4" fill="#ffffff" opacity="0.85" />
    </g>
  );
}
