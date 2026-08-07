/**
 * DollAvatar.tsx — Candy-Tower character renderer.
 *
 * Task #27: 11 distinct poses with unique SVG geometry,
 * full cosmetic-slot coverage (skirt, dress, facialHair, backpack),
 * and backward-compatible aliases for legacy pose names.
 *
 * Pose catalogue (canonical names):
 *   standing              – upright, arms at sides
 *   carrying-beam         – arms out horizontal, holding a beam bar
 *   placing-member        – lean forward, right hand extended + arrow
 *   inspecting            – chin-scratch, thought bubble
 *   calculating           – left arm raised, chalk squiggle
 *   warning               – both arms raised, !! above head
 *   surprised             – arms wide, shock lines, open mouth
 *   celebrating           – arms high, stars
 *   laughing-collapse     – bent forward, tears + ha ha
 *   sheltering-lightning  – arms tent over head, crouched + ⚡
 *   balancing-earthquake  – arms horizontal, ground waves
 *
 * Legacy aliases (accepted, normalized internally):
 *   idle       → standing
 *   wave       → warning
 *   celebrate  → celebrating
 *   inspect    → inspecting
 *   measuring  → unique pose (measuring tape)
 */

import type { DollState } from '@/lib/stateStore';

// ─── Shared pose type ──────────────────────────────────────────────────────────
export type DollPose =
  | 'standing' | 'idle'
  | 'carrying-beam'
  | 'placing-member'
  | 'inspecting' | 'inspect'
  | 'calculating'
  | 'warning' | 'wave'
  | 'surprised'
  | 'celebrating' | 'celebrate'
  | 'laughing-collapse'
  | 'sheltering-lightning'
  | 'balancing-earthquake'
  | 'measuring';

interface DollAvatarProps {
  doll: DollState;
  size?: number;
  showPose?: DollPose;
}

// ─── Normalize alias → canonical ─────────────────────────────────────────────
export function canonicalPose(pose: DollPose): string {
  if (pose === 'idle')      return 'standing';
  if (pose === 'wave')      return 'warning';
  if (pose === 'celebrate') return 'celebrating';
  if (pose === 'inspect')   return 'inspecting';
  return pose;
}

// ─── Per-pose arm rotation angles ─────────────────────────────────────────────
/**
 * L = left-arm SVG rotate() degrees around anchor (40,50).
 *   Positive = arm swings down/right; negative = arm swings up/left.
 * R = right-arm SVG rotate() degrees around anchor (60,50).
 *   Positive = arm swings down/left; negative = arm swings up/right.
 */
const POSE_ARMS: Record<string, { L: number; R: number }> = {
  'standing':              { L:   0,  R:   0 },
  'carrying-beam':         { L: -82,  R:  82 },
  'placing-member':        { L:  15,  R: -55 },
  'inspecting':            { L:   0,  R:  50 },
  'calculating':           { L: -65,  R:   0 },
  'warning':               { L: -80,  R:  80 },
  'surprised':             { L: -70,  R:  70 },
  'celebrating':           { L: -120, R: 120 },
  'laughing-collapse':     { L:  35,  R:  35 },
  'sheltering-lightning':  { L: -52,  R:  52 },
  'balancing-earthquake':  { L: -88,  R:  88 },
  'measuring':             { L: -70,  R:  70 },
};

// ─── Colour helpers ────────────────────────────────────────────────────────────
export function getShirtColor(shirt: string): string {
  if (shirt.includes('blue'))                               return '#2E86AB';
  if (shirt.includes('red'))                                return '#E63946';
  if (shirt.includes('white') || shirt.includes('labcoat')) return '#F8F9FA';
  if (shirt.includes('gray'))                               return '#6C757D';
  if (shirt.includes('green'))                              return '#06A77D';
  if (shirt.includes('orange'))                             return '#FF6B35';
  return '#4ECDC4';
}

export function getPantsColor(pants: string): string {
  if (pants.includes('khaki') || pants.includes('cargo')) return '#C9B79C';
  if (pants.includes('blue')  || pants.includes('jeans')) return '#1A659E';
  if (pants.includes('gray')  || pants.includes('slacks')) return '#6C757D';
  if (pants.includes('red'))                               return '#D62828';
  return '#8D99AE';
}

export function getShoesColor(shoes: string): string {
  if (shoes.includes('brown')) return '#8B4513';
  if (shoes.includes('white')) return '#F8F9FA';
  if (shoes.includes('black')) return '#212529';
  return '#6C757D';
}

function getSkirtColor(skirt: string): string {
  if (skirt.includes('red'))    return '#E63946';
  if (skirt.includes('blue'))   return '#2E86AB';
  if (skirt.includes('green'))  return '#06A77D';
  if (skirt.includes('yellow')) return '#FFD700';
  if (skirt.includes('pink'))   return '#FF69B4';
  if (skirt.includes('purple')) return '#9B59B6';
  if (skirt.includes('black'))  return '#2D2D2D';
  return '#F4A460';
}

function getBackpackColor(bp: string): string {
  if (bp.includes('blueprint')) return '#2E86AB';
  if (bp.includes('tool'))      return '#FF6B35';
  if (bp.includes('messenger')) return '#8B4513';
  return '#6C757D';
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function DollAvatar({ doll, size = 64, showPose = 'standing' }: DollAvatarProps) {
  const pose   = canonicalPose(showPose);
  const arms   = POSE_ARMS[pose] ?? POSE_ARMS['standing'];
  const L      = arms.L;
  const R      = arms.R;

  // Per-pose body transforms
  const bodyTranslate =
    pose === 'laughing-collapse'    ? 'translate(4 8)'  :
    pose === 'sheltering-lightning' ? 'translate(0 6)'  :
    pose === 'celebrating'          ? 'translate(0 -5)' : '';
  const bodyRotate   = pose === 'laughing-collapse' ? 'rotate(20 50 70)' : '';
  const bodyTransform = [bodyRotate, bodyTranslate].filter(Boolean).join(' ');

  // Mouth expression
  const bigSmile  = pose === 'laughing-collapse' || pose === 'celebrating';
  const openMouth = pose === 'surprised' || pose === 'warning';
  const mouthPath = bigSmile ? 'M 43 34 Q 50 40 57 34' : 'M 43 35 Q 50 37 57 35';

  // Bottom garment priority: dress > skirt > pants
  const hasDress = Boolean(doll.dress && doll.dress.length > 2);
  const hasSkirt = !hasDress && Boolean(doll.skirt && doll.skirt.length > 2);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 105"
      className="doll-avatar"
      data-testid="doll-avatar"
      data-pose={pose}
    >
      {/* ── Body group (pose transform) ────────────────────────────── */}
      <g transform={bodyTransform}>

        {/* Head */}
        <circle cx="50" cy="30" r="15" fill={doll.skin} stroke="#000" strokeWidth="1" />

        {/* ── Hair ── */}
        {doll.hairStyle.includes('short') && (
          <path d="M 35 25 Q 40 15 50 15 Q 60 15 65 25"
            fill={doll.hairColor} stroke="#000" strokeWidth="1" />
        )}
        {doll.hairStyle.includes('ponytail') && (
          <>
            <circle cx="50" cy="20" r="8" fill={doll.hairColor} stroke="#000" strokeWidth="1" />
            <ellipse cx="58" cy="22" rx="6" ry="10" fill={doll.hairColor} stroke="#000" strokeWidth="1" />
          </>
        )}
        {doll.hairStyle.includes('long') && (
          <>
            <path d="M 35 25 Q 40 15 50 15 Q 60 15 65 25"
              fill={doll.hairColor} stroke="#000" strokeWidth="1" />
            <rect x="35" y="28" width="5" height="18"
              fill={doll.hairColor} stroke="#000" strokeWidth="0.5" rx="2" />
            <rect x="60" y="28" width="5" height="18"
              fill={doll.hairColor} stroke="#000" strokeWidth="0.5" rx="2" />
          </>
        )}

        {/* ── Hat ── */}
        {doll.hat.includes('hardhat') && (
          <path d="M 35 22 L 35 18 Q 50 12 65 18 L 65 22 Z"
            fill="#FF6B35" stroke="#000" strokeWidth="1" />
        )}
        {doll.hat.includes('baseball') && (
          <>
            <ellipse cx="50" cy="22" rx="13" ry="4" fill="#2E86AB" stroke="#000" strokeWidth="1" />
            <path d="M 50 14 Q 60 18 63 22" fill="#2E86AB" stroke="#000" strokeWidth="1" />
          </>
        )}
        {doll.hat.includes('beret') && (
          <ellipse cx="52" cy="18" rx="10" ry="6" fill="#A23B72" stroke="#000" strokeWidth="1" />
        )}

        {/* ── Glasses ── */}
        {doll.glasses.includes('safety') && (
          <>
            <rect x="39" y="27" width="10" height="7"
              fill="rgba(255,255,255,0.35)" stroke="#333" strokeWidth="1" rx="2" />
            <rect x="51" y="27" width="10" height="7"
              fill="rgba(255,255,255,0.35)" stroke="#333" strokeWidth="1" rx="2" />
            <line x1="49" y1="30" x2="51" y2="30" stroke="#333" strokeWidth="1" />
          </>
        )}
        {doll.glasses.includes('round') && (
          <>
            <circle cx="45" cy="30" r="4"
              fill="rgba(255,255,255,0.5)" stroke="#000" strokeWidth="1" />
            <circle cx="55" cy="30" r="4"
              fill="rgba(255,255,255,0.5)" stroke="#000" strokeWidth="1" />
            <line x1="49" y1="30" x2="51" y2="30" stroke="#000" strokeWidth="1" />
          </>
        )}

        {/* ── Facial hair ── */}
        {doll.facialHair && doll.facialHair.includes('mustache') && (
          <path d="M 44 37 Q 47 39 50 37 Q 53 39 56 37"
            fill="none" stroke={doll.hairColor} strokeWidth="2" strokeLinecap="round" />
        )}
        {doll.facialHair && doll.facialHair.includes('beard') && (
          <path d="M 37 34 Q 37 44 50 46 Q 63 44 63 34"
            fill={doll.hairColor} stroke="#000" strokeWidth="0.5" opacity="0.7" />
        )}
        {doll.facialHair && doll.facialHair.includes('stubble') && (
          [0, 1, 2, 3, 4].map(i => (
            <circle key={i} cx={43 + i * 3.5} cy={38} r={1}
              fill={doll.hairColor} opacity={0.6} />
          ))
        )}

        {/* ── Eyes ── */}
        <circle cx="45" cy="30" r="1.5" fill="#000" />
        <circle cx="55" cy="30" r="1.5" fill="#000" />

        {/* ── Mouth / expression ── */}
        {!openMouth && (
          <path d={mouthPath} stroke="#000" strokeWidth="1" fill="none" />
        )}
        {openMouth && (
          <ellipse cx="50" cy="36" rx="4" ry="3" fill="#cc3333" stroke="#000" strokeWidth="0.5" />
        )}

        {/* ── Shirt / Body ── */}
        <rect x="40" y="45" width="20" height="25"
          fill={getShirtColor(doll.shirt)} stroke="#000" strokeWidth="1" rx="2" />

        {/* ── Left arm ── */}
        <g transform={`rotate(${L} 40 50)`}>
          <rect x="32" y="48" width="8" height="18"
            fill={doll.skin} stroke="#000" strokeWidth="1" rx="4" />
        </g>

        {/* ── Right arm ── */}
        <g transform={`rotate(${-R} 60 50)`}>
          <rect x="60" y="48" width="8" height="18"
            fill={doll.skin} stroke="#000" strokeWidth="1" rx="4" />
        </g>

        {/* ── Tool in right hand ── */}
        {doll.tool.includes('wrench') && (
          <g transform={`rotate(${-R} 60 50)`}>
            <rect x="65" y="62" width="8" height="3"
              fill="#888" stroke="#333" strokeWidth="0.5" rx="1" />
          </g>
        )}
        {doll.tool.includes('hammer') && (
          <g transform={`rotate(${-R} 60 50)`}>
            <rect x="64" y="61" width="2" height="8" fill="#8B4513" stroke="#333" strokeWidth="0.5" />
            <rect x="62" y="59" width="6" height="3" fill="#888" stroke="#333" strokeWidth="0.5" />
          </g>
        )}
        {doll.tool.includes('calculator') && (
          <g transform={`rotate(${-R} 60 50)`}>
            <rect x="63" y="62" width="6" height="8"
              fill="#333" stroke="#000" strokeWidth="0.5" rx="1" />
            <rect x="64" y="63" width="4" height="2" fill="#4ECDC4" />
          </g>
        )}

        {/* ── Backpack ── */}
        {doll.backpack && doll.backpack.length > 2 && (
          <rect x="28" y="47" width="11" height="16"
            fill={getBackpackColor(doll.backpack)} stroke="#000" strokeWidth="0.8" rx="2" opacity="0.85" />
        )}
        {doll.backpack && doll.backpack.includes('blueprint') && (
          <rect x="30" y="40" width="5" height="12"
            fill="#2E86AB" stroke="#000" strokeWidth="0.5" rx="2" />
        )}

        {/* ── Bottom garment ── */}
        {hasDress ? (
          <path d="M 38 70 Q 35 90 40 100 L 60 100 Q 65 90 62 70 Z"
            fill={getSkirtColor(doll.dress)} stroke="#000" strokeWidth="1" />
        ) : hasSkirt ? (
          <path d="M 38 70 L 33 95 L 67 95 L 62 70 Z"
            fill={getSkirtColor(doll.skirt)} stroke="#000" strokeWidth="1" />
        ) : (
          <>
            <rect x="40" y="70" width="9" height="22"
              fill={getPantsColor(doll.pants)} stroke="#000" strokeWidth="1" rx="2" />
            <rect x="51" y="70" width="9" height="22"
              fill={getPantsColor(doll.pants)} stroke="#000" strokeWidth="1" rx="2" />
          </>
        )}

        {/* ── Shoes (for non-dress bottoms) ── */}
        {!hasDress && (
          <>
            <ellipse cx="44" cy="93" rx="6" ry="3"
              fill={getShoesColor(doll.shoes)} stroke="#000" strokeWidth="1" />
            <ellipse cx="56" cy="93" rx="6" ry="3"
              fill={getShoesColor(doll.shoes)} stroke="#000" strokeWidth="1" />
          </>
        )}

        {/* ── Pet ── */}
        {doll.pet.includes('robot') && (
          <>
            <rect x="68" y="80" width="10" height="10"
              fill="#AAA" stroke="#000" strokeWidth="1" rx="2" />
            <circle cx="71" cy="83" r="1.5" fill="#f97316" />
            <circle cx="75" cy="83" r="1.5" fill="#f97316" />
          </>
        )}
        {doll.pet.includes('parrot') && (
          <>
            <circle cx="72" cy="81" r="5" fill="#FF4136" stroke="#000" strokeWidth="0.5" />
            <path d="M 74 78 L 77 75 L 75 78 Z" fill="#FFD700" />
            <circle cx="71" cy="80" r="1.2" fill="#000" />
          </>
        )}
        {doll.pet.includes('owl') && (
          <>
            <ellipse cx="73" cy="82" rx="5" ry="6"
              fill="#8B6914" stroke="#000" strokeWidth="0.5" />
            <circle cx="71" cy="80" r="2" fill="#FFF" stroke="#000" strokeWidth="0.5" />
            <circle cx="75" cy="80" r="2" fill="#FFF" stroke="#000" strokeWidth="0.5" />
            <circle cx="71" cy="80" r="1" fill="#000" />
            <circle cx="75" cy="80" r="1" fill="#000" />
          </>
        )}

      </g>
      {/* end body group */}

      {/* ── Pose-specific overlays (world space, outside body transform) ── */}

      {/* carrying-beam: horizontal bar between arm tips */}
      {pose === 'carrying-beam' && (
        <line x1="20" y1="50" x2="80" y2="50"
          stroke="#8B4513" strokeWidth="5" strokeLinecap="round"
          data-pose-element="beam-bar" />
      )}

      {/* placing-member: arrow from right hand */}
      {pose === 'placing-member' && (
        <g data-pose-element="place-arrow">
          <line x1="66" y1="58" x2="82" y2="63"
            stroke="#f97316" strokeWidth="2" strokeDasharray="3 2" strokeLinecap="round" />
          <polygon points="82,61 85,66 80,64" fill="#f97316" />
        </g>
      )}

      {/* inspecting: thought bubble + chin dot */}
      {pose === 'inspecting' && (
        <g data-pose-element="thought-bubble">
          <circle cx="65" cy="22" r="4" fill="#fff" stroke="#9ca3af" strokeWidth="0.8" opacity="0.9" />
          <circle cx="70" cy="15" r="3" fill="#fff" stroke="#9ca3af" strokeWidth="0.8" opacity="0.9" />
          <circle cx="74" cy="10" r="2" fill="#fff" stroke="#9ca3af" strokeWidth="0.8" opacity="0.9" />
          <text x="62" y="25" fontSize="6" fill="#374151">?</text>
        </g>
      )}

      {/* calculating: chalk squiggle on a mini board */}
      {pose === 'calculating' && (
        <g data-pose-element="chalk-board">
          <path d="M 16 44 L 20 40 L 25 45 L 30 38"
            stroke="#fff" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <text x="12" y="36" fontSize="7" fill="#e5e7eb" fontFamily="monospace">σ=F/A</text>
        </g>
      )}

      {/* warning: !! + sweat drops */}
      {pose === 'warning' && (
        <g data-pose-element="warning-marks">
          <text x="38" y="12" fontSize="14" fill="#ef4444" fontWeight="bold">!!</text>
          <circle cx="35" cy="30" r="2" fill="#93c5fd" opacity="0.8" />
          <circle cx="34" cy="35" r="1.5" fill="#93c5fd" opacity="0.7" />
        </g>
      )}

      {/* surprised: ! + radial shock lines */}
      {pose === 'surprised' && (
        <g data-pose-element="shock-lines">
          <text x="45" y="10" fontSize="14" fill="#f59e0b" fontWeight="bold">!</text>
          {[0, 1, 2, 3, 4].map(i => {
            const angle = (i / 5) * Math.PI * 2;
            return (
              <line key={i}
                x1={50 + Math.cos(angle) * 17} y1={30 + Math.sin(angle) * 17}
                x2={50 + Math.cos(angle) * 23} y2={30 + Math.sin(angle) * 23}
                stroke="#f59e0b" strokeWidth="1.5" />
            );
          })}
        </g>
      )}

      {/* celebrating: stars */}
      {pose === 'celebrating' && (
        <g data-pose-element="stars">
          <text x="20" y="18" fontSize="12">✨</text>
          <text x="68" y="18" fontSize="10">⭐</text>
        </g>
      )}

      {/* laughing-collapse: tears + "ha ha" */}
      {pose === 'laughing-collapse' && (
        <g data-pose-element="laugh-tears">
          <text x="18" y="34" fontSize="7" fill="#374151" fontWeight="bold">ha ha!</text>
          <circle cx="43" cy="34" r="1.5" fill="#93c5fd" opacity="0.9" />
          <circle cx="57" cy="34" r="1.5" fill="#93c5fd" opacity="0.9" />
        </g>
      )}

      {/* sheltering-lightning: ⚡ above + tent lines */}
      {pose === 'sheltering-lightning' && (
        <g data-pose-element="lightning-shelter">
          <text x="44" y="10" fontSize="13">⚡</text>
          <line x1="25" y1="43" x2="50" y2="20"
            stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
          <line x1="75" y1="43" x2="50" y2="20"
            stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
        </g>
      )}

      {/* balancing-earthquake: ground wave */}
      {pose === 'balancing-earthquake' && (
        <g data-pose-element="ground-wave">
          <path d="M 20 100 Q 28 95 36 100 Q 44 105 52 100 Q 60 95 68 100 Q 76 105 84 100"
            fill="none" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" />
          <text x="30" y="96" fontSize="7" fill="#6b7280">~seismic~</text>
        </g>
      )}

      {/* measuring: tape across (legacy pose kept as-is) */}
      {showPose === 'measuring' && (
        <line x1="18" y1="36" x2="82" y2="36"
          stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 2" opacity="0.85"
          data-pose-element="measuring-tape" />
      )}

    </svg>
  );
}
