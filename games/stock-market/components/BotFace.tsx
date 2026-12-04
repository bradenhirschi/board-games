import { useId, type ReactNode } from "react";
import type { RankedBotId } from "../lib/ranked";

/* Portraits of the ranked computer players, drawn on a 100 x 100 grid: a shared head and shoulders
   (Base, Head) with each bot's hair, hat, glasses and clothes on top. */

const INK = "#1d1d1b";
const SW = 2.2;

function Base({ skin, shirt, children }: { skin: string; shirt: string; children?: ReactNode }) {
  return (
    <>
      <path d="M8 106 C10 85 28 77 50 77 C72 77 90 85 92 106 Z" fill={shirt} stroke={INK} strokeWidth={SW} />
      <path d="M42 62 L42 78 Q50 83 58 78 L58 62 Z" fill={skin} stroke={INK} strokeWidth={SW} />
      {children}
    </>
  );
}

function Head({ skin, rx = 19, ry = 22, cy = 47 }: { skin: string; rx?: number; ry?: number; cy?: number }) {
  return (
    <>
      <ellipse cx={50 - rx - 0.5} cy={cy + 3} rx={4.5} ry={6} fill={skin} stroke={INK} strokeWidth={SW} />
      <ellipse cx={50 + rx + 0.5} cy={cy + 3} rx={4.5} ry={6} fill={skin} stroke={INK} strokeWidth={SW} />
      <ellipse cx={50} cy={cy} rx={rx} ry={ry} fill={skin} stroke={INK} strokeWidth={SW} />
    </>
  );
}

const Eyes = ({ y = 49, dx = 0 }: { y?: number; dx?: number }) => (
  <>
    <circle cx={43 + dx} cy={y} r={2.3} fill={INK} />
    <circle cx={57 + dx} cy={y} r={2.3} fill={INK} />
  </>
);
const Brows = ({ y = 43, color = INK, w = 2 }: { y?: number; color?: string; w?: number }) => (
  <path
    d={`M38.5 ${y} Q42.5 ${y - 2.5} 46.5 ${y} M53.5 ${y} Q57.5 ${y - 2.5} 61.5 ${y}`}
    fill="none"
    stroke={color}
    strokeWidth={w}
    strokeLinecap="round"
  />
);
const Nose = () => (
  <path d="M50.5 50 Q48 55.5 51.5 56.5" fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
);
const Smile = ({ d = "M44 61 Q50 65.5 56 61" }: { d?: string }) => (
  <path d={d} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
);
const Cheeks = ({ o = 0.35 }: { o?: number }) => (
  <>
    <circle cx={38.5} cy={56.5} r={3.2} fill="#e0566a" opacity={o} />
    <circle cx={61.5} cy={56.5} r={3.2} fill="#e0566a" opacity={o} />
  </>
);

const FACES: Record<RankedBotId, { bg: string; draw: ReactNode; ring?: string }> = {
  pete: {
    bg: "#90b670",
    draw: (
      <>
        <Base skin="#f4cfa6" shirt="#2f5d9a">
          <path d="M22 86 L62 108" stroke="#c9a46a" strokeWidth={7} />
          <path d="M22 86 L62 108" stroke={INK} strokeWidth={1.2} opacity={0.4} />
        </Base>
        <Head skin="#f4cfa6" rx={19} ry={20.5} cy={49} />
        <path d="M31 46 Q30 52 33 56 L35 45 Z M69 46 Q70 52 67 56 L65 45 Z" fill="#9a5a2c" />
        <Eyes y={50} />
        <Brows y={44.5} />
        <Nose />
        <path d="M42.5 60 Q50 70 57.5 60 Z" fill="#7a2a1f" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <path d="M44.5 60.6 L55.5 60.6 L54.6 62.4 L45.4 62.4 Z" fill="#fff" />
        {[
          [39, 55],
          [41.5, 57.5],
          [37.5, 58.5],
          [61, 55],
          [58.5, 57.5],
          [62.5, 58.5],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={0.9} fill="#b06a3a" />
        ))}
        {/* newsboy cap */}
        <path d="M28.5 42 C27 22 73 20 73.5 40 C62 35 40 35 28.5 42 Z" fill="#7d7f86" stroke={INK} strokeWidth={SW} />
        <path d="M30 41 C44 34 60 34 76 41 C64 48 41 48 30 41 Z" fill="#55575e" stroke={INK} strokeWidth={SW} />
        <path d="M51 22.5 L48 38 M40 26 L44 37 M62 26 L57 37" stroke={INK} strokeWidth={1} opacity={0.35} />
        <circle cx={51} cy={23} r={2.4} fill="#55575e" stroke={INK} strokeWidth={1.4} />
      </>
    ),
  },
  dottie: {
    bg: "#4faba0",
    draw: (
      <>
        {[
          [29, 47, 9],
          [30, 36, 9.5],
          [37, 27, 9.5],
          [48, 22.5, 10],
          [60, 25, 10],
          [69, 34, 9.5],
          [71, 46, 9],
          [27, 57, 7],
          [73, 57, 7],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#a8452c" stroke={INK} strokeWidth={SW} />
        ))}
        <Base skin="#f6d2b8" shirt="#e8a0b8">
          <path d="M38 78 L50 92 L62 78" fill="none" stroke={INK} strokeWidth={1.6} />
          {[33, 38, 43.5, 50, 56.5, 62, 67].map((x, i) => (
            <circle
              key={i}
              cx={x}
              cy={79 + Math.abs(x - 50) * -0.18 + 6}
              r={2.3}
              fill="#fbf7ee"
              stroke={INK}
              strokeWidth={0.9}
            />
          ))}
        </Base>
        <Head skin="#f6d2b8" />
        {[
          [38, 31, 7.5],
          [47, 28, 8],
          [57, 29, 8],
          [65, 34, 6.5],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#a8452c" stroke={INK} strokeWidth={SW} />
        ))}
        <Eyes />
        <Cheeks o={0.45} />
        <Nose />
        {/* cat-eye glasses */}
        <path
          d="M35 45 Q41 42.5 47.5 45 Q47 53 41.5 53 Q36.5 53 35.5 47.5 L33.5 43.5 Z M65 45 Q59 42.5 52.5 45 Q53 53 58.5 53 Q63.5 53 64.5 47.5 L66.5 43.5 Z"
          fill="#fff"
          fillOpacity={0.35}
          stroke={INK}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        <path d="M47.5 46 Q50 44.5 52.5 46" fill="none" stroke={INK} strokeWidth={2} />
        <path d="M44.5 60.5 Q50 58.8 55.5 60.5 Q50 65.5 44.5 60.5 Z" fill="#c2334b" stroke={INK} strokeWidth={1.2} />
      </>
    ),
  },
  gus: {
    bg: "#ebbc57",
    draw: (
      <>
        <Base skin="#e2ab84" shirt="#b8442f">
          <path d="M30 80 L34 106 M70 80 L66 106" stroke="#4b3423" strokeWidth={4} />
          <path d="M8 92 L92 92 M8 99 L92 99 M20 80 L20 106 M80 80 L80 106" stroke="#7d2a1d" strokeWidth={1.6} />
        </Base>
        <Head skin="#e2ab84" />
        <Brows y={43} color="#e6e3dc" w={4} />
        <path
          d="M39 49 Q43 47 47 49 M53 49 Q57 47 61 49"
          fill="none"
          stroke={INK}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {/* beard and moustache */}
        <path
          d="M30.5 50 C30 76 41 87 50 87 C59 87 70 76 69.5 50 C64 59 58 61 50 61 C42 61 36 59 30.5 50 Z"
          fill="#e6e3dc"
          stroke={INK}
          strokeWidth={SW}
        />
        <path
          d="M38 74 Q41 79 44 76 M56 76 Q59 79 62 74 M47 80 Q50 84 53 80"
          fill="none"
          stroke={INK}
          strokeWidth={1}
          opacity={0.4}
        />
        <circle cx={50} cy={53} r={4.3} fill="#d18a6a" stroke={INK} strokeWidth={1.6} />
        <path
          d="M38.5 60 Q44 54.5 50 58.5 Q56 54.5 61.5 60 Q56 63.5 50 61.5 Q44 63.5 38.5 60 Z"
          fill="#d3cfc6"
          stroke={INK}
          strokeWidth={1.8}
        />
        {/* hat */}
        <path d="M33 35 C32 17 68 17 67 35 Z" fill="#8a5a32" stroke={INK} strokeWidth={SW} />
        <path d="M33.5 30 L66.5 30 L67 35 L33 35 Z" fill="#5a3a20" />
        <ellipse cx={50} cy={35.5} rx={31} ry={6} fill="#8a5a32" stroke={INK} strokeWidth={SW} />
      </>
    ),
  },
  hank: {
    bg: "#e89c4b",
    draw: (
      <>
        <Base skin="#c68a5e" shirt="#2c3e66">
          <path d="M40 78 L50 88 L60 78 L56 77 L50 82 L44 77 Z" fill="#dfe4ec" stroke={INK} strokeWidth={1.4} />
          <path d="M48.5 85 L51.5 85 L53 104 L50 107 L47 104 Z" fill="#1a2540" />
          <path d="M66 89 L70 87 L74 89 L73 95 L70 97 L67 95 Z" fill="#e3b341" stroke={INK} strokeWidth={1.2} />
        </Base>
        <Head skin="#c68a5e" />
        <Eyes />
        <Brows y={43.5} w={2.6} />
        <Nose />
        <path
          d="M39.5 59.5 Q45 54 50 57.5 Q55 54 60.5 59.5 Q55 62 50 60 Q45 62 39.5 59.5 Z"
          fill="#3b2516"
          stroke={INK}
          strokeWidth={1.4}
        />
        <Smile d="M45.5 64 Q50 66 54.5 64" />
        {/* police cap */}
        <path
          d="M23 27 C30 15 70 15 77 27 L70 36 L30 36 Z"
          fill="#23324f"
          stroke={INK}
          strokeWidth={SW}
          strokeLinejoin="round"
        />
        <rect x={30} y={34} width={40} height={6.5} fill="#151e33" stroke={INK} strokeWidth={SW} />
        <path d="M29.5 40.5 C40 47.5 60 47.5 70.5 40.5 Z" fill="#0f1420" stroke={INK} strokeWidth={1.8} />
        <path
          d="M50 21.5 L53.5 24.5 L52.5 29 L50 30.5 L47.5 29 L46.5 24.5 Z"
          fill="#e3b341"
          stroke={INK}
          strokeWidth={1.2}
        />
      </>
    ),
  },
  ned: {
    bg: "#e37358",
    draw: (
      <>
        <Base skin="#f2d2b6" shirt="#8b6a4a">
          <path d="M40 78 L50 96 L60 78 Z" fill="#f7f4ea" stroke={INK} strokeWidth={1.4} />
          <path d="M43 80 L50 84 L43 88 Z M57 80 L50 84 L57 88 Z" fill="#c23a35" stroke={INK} strokeWidth={1.2} />
        </Base>
        <Head skin="#f2d2b6" />
        <path d="M30.5 47 Q30 38 34 34 L36 46 Z M69.5 47 Q70 38 66 34 L64 46 Z" fill="#7a5638" />
        <path d="M37 31 Q50 25 63 30 M38 34 Q50 28.5 62 33" fill="none" stroke="#7a5638" strokeWidth={1.6} />
        {/* worried brows, round glasses */}
        <path d="M37.5 41.5 L46 38.5 M54 38.5 L62.5 41.5" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <circle cx={42.5} cy={48.5} r={6.6} fill="#fff" fillOpacity={0.35} stroke={INK} strokeWidth={2} />
        <circle cx={57.5} cy={48.5} r={6.6} fill="#fff" fillOpacity={0.35} stroke={INK} strokeWidth={2} />
        <path d="M49 48 L51 48" stroke={INK} strokeWidth={2} />
        <circle cx={42.5} cy={49} r={1.7} fill={INK} />
        <circle cx={57.5} cy={49} r={1.7} fill={INK} />
        <Nose />
        <path
          d="M42.5 62.5 Q45 59.5 47.5 62.5 Q50 65.5 52.5 62.5 Q55 59.5 57.5 62.5"
          fill="none"
          stroke={INK}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <path d="M72 30 Q76 37 72 40 Q68 37 72 30 Z" fill="#9fd3ea" stroke={INK} strokeWidth={1.3} />
        <path d="M26 36 Q29 41 26 43 Q23 41 26 36 Z" fill="#9fd3ea" stroke={INK} strokeWidth={1.3} />
      </>
    ),
  },
  rose: {
    bg: "#d7649c",
    draw: (
      <>
        <circle cx={50} cy={22} r={9.5} fill="#e9e7e2" stroke={INK} strokeWidth={SW} />
        <Base skin="#f3d4bd" shirt="#b7a3d6">
          <path d="M39 78 Q44 86 50 86 Q56 86 61 78" fill="#fbf7ee" stroke={INK} strokeWidth={1.6} />
          <circle cx={68} cy={90} r={3.2} fill="#e3b341" stroke={INK} strokeWidth={1.2} />
          <path d="M50 86 L50 107" stroke={INK} strokeWidth={1.2} />
        </Base>
        <Head skin="#f3d4bd" />
        <path
          d="M30.5 49 C27 24 73 24 69.5 49 C66 37 56 33 50 33 C44 33 34 37 30.5 49 Z"
          fill="#e9e7e2"
          stroke={INK}
          strokeWidth={SW}
        />
        <path d="M40 37 Q46 34 50 36 M50 36 Q55 34 61 37" fill="none" stroke={INK} strokeWidth={1} opacity={0.35} />
        <path
          d="M39.5 47.5 Q43 45.5 46.5 47.5 M53.5 47.5 Q57 45.5 60.5 47.5"
          fill="none"
          stroke={INK}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Cheeks o={0.5} />
        <Nose />
        {/* reading glasses on the end of the nose */}
        <path
          d="M37.5 51 L47.5 51 Q47 57 42.5 57 Q38 57 37.5 51 Z M52.5 51 L62.5 51 Q62 57 57.5 57 Q53 57 52.5 51 Z"
          fill="#fff"
          fillOpacity={0.35}
          stroke={INK}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <path d="M47.5 51.5 Q50 50 52.5 51.5" fill="none" stroke={INK} strokeWidth={1.6} />
        <Smile d="M44.5 61.5 Q50 65.5 55.5 61.5" />
      </>
    ),
  },
  della: {
    bg: "#54a6be",
    draw: (
      <>
        <path
          d="M29 48 C25 22 75 22 71 48 L73 62 L66 62 L65 50 L35 50 L34 62 L27 62 Z"
          fill="#2b2b2b"
          stroke={INK}
          strokeWidth={SW}
        />
        <Base skin="#b97a52" shirt="#262a2e">
          <path d="M14 92 Q30 80 42 79 M86 92 Q70 80 58 79" fill="none" stroke="#ebbc57" strokeWidth={4} />
          <path d="M44 79 L50 86 L56 79" fill="none" stroke="#3a3f45" strokeWidth={2} />
        </Base>
        <Head skin="#b97a52" />
        <path
          d="M30.5 47 C29 30 71 30 69.5 47 C64 40 60 38 52 38 L46 41 C40 40 34 42 30.5 47 Z"
          fill="#2b2b2b"
          stroke={INK}
          strokeWidth={SW}
        />
        <Eyes />
        <Brows y={44} w={2.4} />
        <Nose />
        <Smile d="M43.5 60.5 Q50 66.5 56.5 60.5" />
        {/* diving mask pushed up */}
        <path d="M31 36 L69 36" stroke={INK} strokeWidth={4} />
        <path
          d="M36 29 Q50 24 64 29 Q66 36 62 40 Q56 42 50 39 Q44 42 38 40 Q34 36 36 29 Z"
          fill="#bfe3ea"
          stroke={INK}
          strokeWidth={2.6}
          strokeLinejoin="round"
        />
        <path d="M41 30 L46 29" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      </>
    ),
  },
  vera: {
    bg: "#e35b52",
    draw: (
      <>
        <path
          d="M30 50 C27 24 73 24 70 50 L71 64 L64 62 L36 62 L29 64 Z"
          fill="#2e2019"
          stroke={INK}
          strokeWidth={SW}
        />
        <Base skin="#8d5a3b" shirt="#f5f3ea">
          <path d="M42 78 L36 106 M58 78 L64 106" stroke={INK} strokeWidth={1.4} />
          <path d="M41 79 Q38 95 46 97 Q53 98 55 90" fill="none" stroke="#5a5f66" strokeWidth={2.4} />
          <circle cx={55.5} cy={88.5} r={3.3} fill="#c9cdd2" stroke={INK} strokeWidth={1.2} />
          <path d="M59 79 Q62 86 59 90" fill="none" stroke="#5a5f66" strokeWidth={2.4} />
        </Base>
        <Head skin="#8d5a3b" />
        <path
          d="M30.5 47 C29 25 71 25 69.5 47 C62 34 50 32 42 35 C36 37 33 41 30.5 47 Z"
          fill="#2e2019"
          stroke={INK}
          strokeWidth={SW}
        />
        <Eyes />
        <Brows y={43.5} />
        <Nose />
        <Smile d="M44.5 61 Q50 64.5 55.5 61" />
        {/* head mirror */}
        <path d="M31 38 Q50 31 69 38" fill="none" stroke="#3a3f45" strokeWidth={2.4} />
        <circle cx={43} cy={31} r={8.5} fill="#dde2e6" stroke={INK} strokeWidth={SW} />
        <circle cx={43} cy={31} r={5} fill="none" stroke="#fff" strokeWidth={1.4} opacity={0.8} />
        <circle cx={43} cy={31} r={1.4} fill={INK} />
      </>
    ),
  },
  tess: {
    bg: "#ebbc57",
    draw: (
      <>
        <circle cx={29} cy={54} r={7} fill="#c4512c" stroke={INK} strokeWidth={SW} />
        <circle cx={71} cy={54} r={7} fill="#c4512c" stroke={INK} strokeWidth={SW} />
        <Base skin="#f1c9a5" shirt="#f7f4ea">
          <path
            d="M8 106 C10 88 22 80 36 78 L44 106 Z M92 106 C90 88 78 80 64 78 L56 106 Z"
            fill="#3a3a38"
            stroke={INK}
            strokeWidth={1.6}
          />
          <path d="M45 79 L50 84 L55 79" fill="none" stroke={INK} strokeWidth={1.4} />
        </Base>
        <Head skin="#f1c9a5" />
        <path
          d="M30.5 48 C26 16 74 16 69.5 48 C66 40 58 37 50 37 C42 37 34 40 30.5 48 Z"
          fill="#c4512c"
          stroke={INK}
          strokeWidth={SW}
        />
        {/* eyes glancing sideways */}
        <circle cx={43} cy={49} r={3.4} fill="#fff" stroke={INK} strokeWidth={1.3} />
        <circle cx={57} cy={49} r={3.4} fill="#fff" stroke={INK} strokeWidth={1.3} />
        <circle cx={41.3} cy={49.3} r={1.8} fill={INK} />
        <circle cx={55.3} cy={49.3} r={1.8} fill={INK} />
        <path
          d="M38.5 43.5 Q42.5 42 46.5 43.5 M53.5 42.5 Q57.5 40 61.5 42"
          fill="none"
          stroke={INK}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Nose />
        <Smile d="M44 61.5 Q51 64.5 56.5 59.5" />
        {/* pencil behind the ear */}
        <path d="M66 47 L80 36" stroke="#e3b341" strokeWidth={3.4} strokeLinecap="round" />
        <path d="M66 47 L80 36" stroke={INK} strokeWidth={0.8} opacity={0.5} />
        {/* green eyeshade */}
        <path
          d="M28 38 C40 33.5 60 33.5 72 38 L66.5 46 C57 42.5 43 42.5 33.5 46 Z"
          fill="#3f9a5a"
          fillOpacity={0.88}
          stroke={INK}
          strokeWidth={SW}
          strokeLinejoin="round"
        />
        <path d="M29 38 C40 34 60 34 71 38" fill="none" stroke="#1f5a33" strokeWidth={2.4} />
      </>
    ),
  },
  chairman: {
    bg: "#194b39",
    ring: "#d9b44a",
    draw: (
      <>
        <Base skin="#efc9a6" shirt="#1e2c48">
          <path
            d="M14 90 L14 106 M22 84 L22 106 M30 80 L30 106 M70 80 L70 106 M78 84 L78 106 M86 90 L86 106"
            stroke="#6b7a99"
            strokeWidth={0.9}
          />
          <path d="M40 78 L50 98 L60 78 Z" fill="#f7f4ea" stroke={INK} strokeWidth={1.4} />
          <path d="M47.5 82 L52.5 82 L54 99 L50 104 L46 99 Z" fill="#b8322a" stroke={INK} strokeWidth={1.2} />
          <path d="M40 78 L46 92 L36 84 Z M60 78 L54 92 L64 84 Z" fill="#26375a" stroke={INK} strokeWidth={1.2} />
          <path d="M66 91 L73 89 L72 93 Z" fill="#f7f4ea" stroke={INK} strokeWidth={0.9} />
        </Base>
        <Head skin="#efc9a6" />
        <path
          d="M30.5 47 C28.5 14.5 71.5 14.5 69.5 47 C67 36 60 31 54 33 L50 37 L46 33 C40 31 33 36 30.5 47 Z"
          fill="#c9cbcf"
          stroke={INK}
          strokeWidth={SW}
        />
        <path d="M37 33 Q46 27 54 31 M57 30 Q63 31 66 36" fill="none" stroke="#9a9ca1" strokeWidth={1.2} />
        {/* heavy black glasses */}
        <rect x={35.5} y={44} width={12} height={9} rx={2} fill="#fff" fillOpacity={0.3} stroke={INK} strokeWidth={3} />
        <rect x={52.5} y={44} width={12} height={9} rx={2} fill="#fff" fillOpacity={0.3} stroke={INK} strokeWidth={3} />
        <path d="M47.5 47.5 L52.5 47.5" stroke={INK} strokeWidth={2.6} />
        <circle cx={41.5} cy={48.8} r={1.8} fill={INK} />
        <circle cx={58.5} cy={48.8} r={1.8} fill={INK} />
        <path d="M37 41 L46 40 M54 40 L63 41" stroke="#8d8f94" strokeWidth={2.6} strokeLinecap="round" />
        <Nose />
        <Smile d="M43.5 61 Q51 65 57 60" />
      </>
    ),
  },
};

export default function BotFace({ id, size }: { id: RankedBotId; size: number }) {
  const clip = useId();
  const f = FACES[id];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="face" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <circle cx={50} cy={50} r={49} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <circle cx={50} cy={50} r={50} fill={f.bg} />
        {f.draw}
      </g>
      <circle cx={50} cy={50} r={f.ring ? 47.5 : 49} fill="none" stroke={f.ring ?? INK} strokeWidth={f.ring ? 4 : 2} />
      {f.ring && <circle cx={50} cy={50} r={49.3} fill="none" stroke={INK} strokeWidth={1.4} />}
    </svg>
  );
}
