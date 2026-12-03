"use client";

import { useId } from "react";

type Scene = "pizza" | "knots" | "bread" | "wings" | "salad" | "soda" | "water";

type Look = {
  scene: Scene;
  bg0: string;
  bg1: string;
  sauce: string;
  cheese: string;
  crust: string;
};

const LOOKS: Record<string, Look> = {
  cheese: {
    scene: "pizza",
    bg0: "#f7f0e6",
    bg1: "#e8d5bc",
    sauce: "#c23b24",
    cheese: "#f3df8a",
    crust: "#d9a15a",
  },
  pepperoni: {
    scene: "pizza",
    bg0: "#f8eee8",
    bg1: "#e7cbb8",
    sauce: "#b8321f",
    cheese: "#f0d57a",
    crust: "#d29652",
  },
  sausage: {
    scene: "pizza",
    bg0: "#f7efe4",
    bg1: "#e4d0b4",
    sauce: "#b8321f",
    cheese: "#efd48a",
    crust: "#d29652",
  },
  garden: {
    scene: "pizza",
    bg0: "#f3f6ee",
    bg1: "#d5e2c8",
    sauce: "#c23b24",
    cheese: "#f2dfa0",
    crust: "#d9a15a",
  },
  margherita: {
    scene: "pizza",
    bg0: "#f7f3ea",
    bg1: "#e6dcc4",
    sauce: "#c23b24",
    cheese: "#f7f2e4",
    crust: "#d9a15a",
  },
  meat: {
    scene: "pizza",
    bg0: "#f6ebe4",
    bg1: "#e4c8b4",
    sauce: "#a82818",
    cheese: "#efd27a",
    crust: "#c98a48",
  },
  hawaiian: {
    scene: "pizza",
    bg0: "#fbf6ea",
    bg1: "#f0ddb0",
    sauce: "#c23b24",
    cheese: "#f3df8a",
    crust: "#d9a15a",
  },
  white: {
    scene: "pizza",
    bg0: "#f7f4ee",
    bg1: "#e6e0d4",
    sauce: "#f4efe4",
    cheese: "#f8f4ea",
    crust: "#d9a15a",
  },
  "bbq-chicken": {
    scene: "pizza",
    bg0: "#f8efe6",
    bg1: "#e7cbb0",
    sauce: "#7a2f12",
    cheese: "#efd48a",
    crust: "#d29652",
  },
  mushroom: {
    scene: "pizza",
    bg0: "#f4efe8",
    bg1: "#ddd0c0",
    sauce: "#c23b24",
    cheese: "#f0dca0",
    crust: "#d9a15a",
  },
  "side-knots": {
    scene: "knots",
    bg0: "#f8f1e4",
    bg1: "#efd7a8",
    sauce: "#e2b15a",
    cheese: "#f6e7b2",
    crust: "#c98a48",
  },
  "side-bread": {
    scene: "bread",
    bg0: "#fbf6ec",
    bg1: "#f0ddb4",
    sauce: "#f2d56b",
    cheese: "#fff3c2",
    crust: "#e7b15a",
  },
  "side-wings": {
    scene: "wings",
    bg0: "#fdeee6",
    bg1: "#f0c7aa",
    sauce: "#e25822",
    cheese: "#f6d7a2",
    crust: "#f0b27a",
  },
  "side-salad": {
    scene: "salad",
    bg0: "#eef6ea",
    bg1: "#cfe3c4",
    sauce: "#3c9a45",
    cheese: "#e24b3b",
    crust: "#f7f4ee",
  },
  "drink-soda": {
    scene: "soda",
    bg0: "#eef3f8",
    bg1: "#d5e2f0",
    sauce: "#c81e1e",
    cheese: "#f4f7fb",
    crust: "#d7dde6",
  },
  "drink-water": {
    scene: "water",
    bg0: "#eef6fb",
    bg1: "#d3e7f4",
    sauce: "#7ec8ea",
    cheese: "#f7fbfe",
    crust: "#b9d7ea",
  },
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
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="240" fill={`url(#${bg})`} />
      {look.scene === "pizza" ? <Pizza itemId={itemId} look={look} /> : null}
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

function Pizza({ itemId, look }: { itemId: string; look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="198" rx="94" ry="14" fill="#000000" opacity="0.12" />
      <circle cx="160" cy="122" r="88" fill={look.crust} />
      <circle cx="160" cy="122" r="72" fill={look.sauce} />
      <circle cx="160" cy="122" r="66" fill={look.cheese} opacity="0.92" />
      <path
        d="M108 96c18-10 36-8 52 2M168 88c16 4 30 14 38 28M118 148c14 12 34 18 52 12"
        fill="none"
        stroke="#fff6c8"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.55"
      />
      {pizzaToppings(itemId)}
      <ellipse cx="128" cy="92" rx="26" ry="10" fill="#ffffff" opacity="0.22" />
    </g>
  );
}

function pizzaToppings(itemId: string) {
  switch (itemId) {
    case "pepperoni":
      return (
        <g fill="#c41e12">
          {[
            [124, 100],
            [166, 94],
            [204, 118],
            [120, 140],
            [158, 136],
            [196, 154],
            [146, 168],
            [184, 112],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="11" />
          ))}
          <g fill="#a31810" opacity="0.35">
            {[
              [124, 100],
              [166, 94],
              [204, 118],
              [158, 136],
            ].map(([x, y]) => (
              <circle key={`i-${x}-${y}`} cx={x} cy={y} r="4" />
            ))}
          </g>
        </g>
      );
    case "sausage":
      return (
        <g>
          {[
            [126, 104, 18],
            [170, 98, -12],
            [200, 128, 28],
            [138, 150, -20],
            [182, 154, 10],
          ].map(([x, y, rot]) => (
            <ellipse
              key={`${x}-${y}`}
              cx={x}
              cy={y}
              rx="14"
              ry="8"
              fill="#7a3f22"
              transform={`rotate(${rot} ${x} ${y})`}
            />
          ))}
          {[
            [148, 118],
            [176, 138],
          ].map(([x, y]) => (
            <circle key={`p-${x}-${y}`} cx={x} cy={y} r="5" fill="#3e8f45" />
          ))}
          <path d="M116 126c10-8 18-4 24 2" stroke="#d4552a" strokeWidth="4" fill="none" />
        </g>
      );
    case "garden":
      return (
        <g>
          {[
            [128, 108],
            [172, 100],
            [204, 130],
            [136, 150],
            [180, 156],
          ].map(([x, y]) => (
            <ellipse key={`m-${x}-${y}`} cx={x} cy={y} rx="12" ry="8" fill="#c4a574" />
          ))}
          {[
            [150, 120],
            [188, 118],
            [160, 148],
          ].map(([x, y]) => (
            <circle key={`p-${x}-${y}`} cx={x} cy={y} r="6" fill="#2f8f45" />
          ))}
          <path d="M118 134c12-10 20-6 28 4M186 146c10 6 18 4 24-4" stroke="#d64532" strokeWidth="5" fill="none" />
        </g>
      );
    case "margherita":
      return (
        <g>
          {[
            [134, 112],
            [176, 108],
            [156, 146],
            [196, 140],
          ].map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="16" ry="11" fill="#f7f8f2" stroke="#e8e2d4" />
          ))}
          <path
            d="M148 118c6-10 14-8 16 2c6-8 14-4 12 6c-8 2-16 0-28-8z"
            fill="#2f8a46"
          />
          <path
            d="M178 148c6-8 12-6 14 2c5-6 12-2 10 6c-7 1-14-1-24-8z"
            fill="#2f8a46"
          />
        </g>
      );
    case "meat":
      return (
        <g>
          {[
            [124, 104],
            [168, 96],
            [204, 120],
            [132, 148],
            [176, 144],
            [196, 166],
          ].map(([x, y]) => (
            <circle key={`pep-${x}-${y}`} cx={x} cy={y} r="10" fill="#c41e12" />
          ))}
          {[
            [148, 118, 20],
            [186, 132, -15],
          ].map(([x, y, rot]) => (
            <ellipse
              key={`s-${x}-${y}`}
              cx={x}
              cy={y}
              rx="13"
              ry="7"
              fill="#7a3f22"
              transform={`rotate(${rot} ${x} ${y})`}
            />
          ))}
          <rect x="152" y="156" width="22" height="8" rx="3" fill="#6b3a22" transform="rotate(-18 163 160)" />
        </g>
      );
    case "hawaiian":
      return (
        <g>
          {[
            [130, 108],
            [176, 100],
            [202, 134],
            [142, 152],
          ].map(([x, y]) => (
            <rect
              key={`h-${x}-${y}`}
              x={x - 10}
              y={y - 6}
              width="20"
              height="12"
              rx="3"
              fill="#e07a8a"
              transform={`rotate(${(x + y) % 30} ${x} ${y})`}
            />
          ))}
          {[
            [158, 126],
            [184, 152],
            [120, 136],
          ].map(([x, y]) => (
            <polygon
              key={`p-${x}-${y}`}
              points={`${x},${y - 9} ${x + 8},${y + 6} ${x - 8},${y + 6}`}
              fill="#f0c43a"
            />
          ))}
        </g>
      );
    case "white":
      return (
        <g>
          {[
            [134, 114],
            [176, 108],
            [156, 146],
            [198, 142],
          ].map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="15" ry="10" fill="#fffaf0" stroke="#e8dfcf" />
          ))}
          {[
            [148, 128],
            [186, 124],
            [168, 156],
          ].map(([x, y]) => (
            <circle key={`g-${x}-${y}`} cx={x} cy={y} r="3.5" fill="#d9c27a" />
          ))}
        </g>
      );
    case "bbq-chicken":
      return (
        <g>
          {[
            [128, 110, 25],
            [172, 102, -10],
            [200, 134, 15],
            [140, 150, -20],
            [180, 156, 8],
          ].map(([x, y, rot]) => (
            <ellipse
              key={`${x}-${y}`}
              cx={x}
              cy={y}
              rx="15"
              ry="8"
              fill="#c45a1a"
              transform={`rotate(${rot} ${x} ${y})`}
            />
          ))}
          <path d="M118 130c14-8 22-2 30 8M176 120c10 8 22 6 30-2" stroke="#5c2410" strokeWidth="3" fill="none" />
        </g>
      );
    case "mushroom":
      return (
        <g>
          {[
            [130, 108],
            [170, 98],
            [202, 126],
            [138, 148],
            [182, 154],
            [160, 128],
          ].map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <ellipse cx={x} cy={y} rx="13" ry="9" fill="#c4a574" />
              <ellipse cx={x} cy={y + 2} rx="7" ry="4" fill="#8d6a45" opacity="0.45" />
            </g>
          ))}
        </g>
      );
    default:
      // Cheese — stretchy melt patches only.
      return (
        <g fill="#fff4b8" opacity="0.7">
          <ellipse cx="136" cy="112" rx="18" ry="10" />
          <ellipse cx="180" cy="128" rx="20" ry="11" />
          <ellipse cx="156" cy="152" rx="16" ry="9" />
        </g>
      );
  }
}

function Knots({ look }: { look: Look }) {
  const knots = [
    [100, 118, -24],
    [160, 104, 14],
    [216, 120, -8],
    [118, 164, 18],
    [176, 158, -16],
    [226, 164, 12],
  ];
  return (
    <g>
      <ellipse cx="160" cy="198" rx="108" ry="14" fill="#000000" opacity="0.1" />
      {knots.map(([x, y, rotate]) => (
        <g key={`${x}-${y}`} transform={`rotate(${rotate} ${x} ${y})`}>
          <path
            d={`M${x - 22} ${y} C${x - 22} ${y - 18} ${x + 8} ${y - 18} ${x + 8} ${y} C${x + 8} ${y + 18} ${x - 22} ${y + 18} ${x - 22} ${y} Z`}
            fill={look.sauce}
          />
          <path
            d={`M${x - 6} ${y - 16} C${x + 18} ${y - 16} ${x + 18} ${y + 16} ${x - 6} ${y + 16}`}
            fill="none"
            stroke={look.crust}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <circle cx={x + 2} cy={y} r="5" fill={look.cheese} />
        </g>
      ))}
      <path d="M84 146h28M210 150h24" stroke="#f6e7b2" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
    </g>
  );
}

function Bread({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="196" rx="112" ry="14" fill="#000000" opacity="0.1" />
      <rect x="48" y="86" width="224" height="88" rx="16" fill={look.crust} />
      <rect x="58" y="96" width="204" height="68" rx="12" fill={look.sauce} />
      <rect x="66" y="104" width="188" height="40" rx="8" fill={look.cheese} opacity="0.9" />
      {[78, 118, 158, 198, 238].map((x) => (
        <line key={x} x1={x} y1="108" x2={x} y2="156" stroke="#e7b15a" strokeWidth="3" opacity="0.55" />
      ))}
      <path d="M78 120c20-8 40-4 56 4M170 124c24-6 40 0 58 8" stroke="#fff8dc" strokeWidth="4" fill="none" opacity="0.65" />
    </g>
  );
}

function Wings({ look }: { look: Look }) {
  const wings = [
    [108, 130, -32],
    [164, 112, 4],
    [218, 134, 28],
  ];
  return (
    <g>
      <ellipse cx="160" cy="198" rx="100" ry="14" fill="#000000" opacity="0.1" />
      <ellipse cx="160" cy="170" rx="70" ry="16" fill="#f7efe4" opacity="0.8" />
      {wings.map(([x, y, rotate]) => (
        <g key={`${x}-${y}`} transform={`rotate(${rotate} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx="36" ry="16" fill={look.sauce} />
          <ellipse cx={x - 8} cy={y - 2} rx="18" ry="10" fill={look.crust} opacity="0.55" />
          <rect x={x + 24} y={y - 5} width="22" height="10" rx="4" fill="#f4e2c4" />
          <circle cx={x + 44} cy={y} r="5" fill="#f4e2c4" />
        </g>
      ))}
      <circle cx="126" cy="168" r="4" fill="#7a2f12" opacity="0.4" />
      <circle cx="188" cy="172" r="3" fill="#7a2f12" opacity="0.4" />
    </g>
  );
}

function Salad({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="188" rx="100" ry="18" fill="#000000" opacity="0.08" />
      <ellipse cx="160" cy="168" rx="96" ry="30" fill={look.crust} />
      <ellipse cx="160" cy="158" rx="84" ry="24" fill="#dfe6d4" />
      <ellipse cx="128" cy="126" rx="34" ry="22" fill={look.sauce} />
      <ellipse cx="170" cy="114" rx="38" ry="24" fill="#67b85a" />
      <ellipse cx="200" cy="132" rx="28" ry="18" fill="#8dca63" />
      <ellipse cx="148" cy="144" rx="26" ry="16" fill="#4fa24f" />
      <circle cx="142" cy="138" r="8" fill={look.cheese} />
      <circle cx="186" cy="146" r="7" fill={look.cheese} />
      <circle cx="168" cy="152" r="5" fill="#f2d15a" />
      <path d="M120 148c10-2 16 4 18 10" stroke="#d9c27a" strokeWidth="4" fill="none" />
      <path d="M196 140c8 2 12 8 10 14" stroke="#d9c27a" strokeWidth="4" fill="none" />
    </g>
  );
}

function Soda({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="200" rx="48" ry="11" fill="#000000" opacity="0.12" />
      <rect x="118" y="70" width="84" height="118" rx="14" fill={look.sauce} />
      <rect x="124" y="78" width="72" height="28" rx="8" fill="#ffffff" opacity="0.92" />
      <text x="160" y="98" textAnchor="middle" fontSize="14" fontWeight="700" fill={look.sauce}>
        SODA
      </text>
      <rect x="126" y="116" width="68" height="58" rx="6" fill="#9e1414" />
      <ellipse cx="160" cy="70" rx="42" ry="10" fill="#e8eef5" />
      <rect x="154" y="42" width="10" height="34" rx="4" fill={look.crust} />
      <circle cx="172" cy="48" r="14" fill="#f4f7fb" stroke={look.crust} />
      <path d="M134 150c10-6 20-4 28 2" stroke="#ffffff" strokeWidth="3" opacity="0.35" fill="none" />
    </g>
  );
}

function Bottle({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="160" cy="202" rx="42" ry="10" fill="#000000" opacity="0.1" />
      <rect x="142" y="36" width="36" height="26" rx="8" fill={look.crust} />
      <rect x="150" y="28" width="20" height="14" rx="4" fill="#9ecae8" />
      <path
        d="M134 72h52l14 24v86a18 18 0 0 1-18 18h-44a18 18 0 0 1-18-18v-86z"
        fill="#d9ebf7"
        stroke={look.crust}
      />
      <path
        d="M142 108h44l8 14v68a10 10 0 0 1-10 10h-40a10 10 0 0 1-10-10v-68z"
        fill={look.sauce}
        opacity="0.55"
      />
      <rect x="148" y="126" width="32" height="28" rx="4" fill="#ffffff" opacity="0.8" />
      <text x="164" y="146" textAnchor="middle" fontSize="11" fontWeight="700" fill="#4a7ea0">
        H2O
      </text>
      <path d="M148 96c10-4 22-2 30 4" stroke="#ffffff" strokeWidth="3" opacity="0.5" fill="none" />
    </g>
  );
}
