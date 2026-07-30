import type { DollState } from '@/lib/stateStore';

interface DollAvatarProps {
  doll: DollState;
  size?: number;
  showPose?: 'idle' | 'wave' | 'celebrate' | 'inspect' | 'measuring';
}

export default function DollAvatar({ doll, size = 64, showPose = 'idle' }: DollAvatarProps) {
  const leftArmAngle  = showPose === 'wave' ? -45 : showPose === 'celebrate' ? -90 : showPose === 'measuring' ? -70 : 0;
  const rightArmAngle = showPose === 'celebrate' ? 90 : showPose === 'measuring' ? 70 : 0;
  
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="doll-avatar"
      data-testid="doll-avatar"
    >
      {/* Head */}
      <circle cx="50" cy="30" r="15" fill={doll.skin} stroke="#000" strokeWidth="1" />
      
      {/* Hair */}
      {doll.hairStyle.includes('short') && (
        <path d="M 35 25 Q 40 15 50 15 Q 60 15 65 25" fill={doll.hairColor} stroke="#000" strokeWidth="1" />
      )}
      {doll.hairStyle.includes('ponytail') && (
        <>
          <circle cx="50" cy="20" r="8" fill={doll.hairColor} stroke="#000" strokeWidth="1" />
          <ellipse cx="58" cy="22" rx="6" ry="10" fill={doll.hairColor} stroke="#000" strokeWidth="1" />
        </>
      )}
      {doll.hairStyle.includes('long') && (
        <>
          <path d="M 35 25 Q 40 15 50 15 Q 60 15 65 25" fill={doll.hairColor} stroke="#000" strokeWidth="1" />
          <rect x="38" y="30" width="5" height="15" fill={doll.hairColor} stroke="#000" strokeWidth="0.5" />
          <rect x="57" y="30" width="5" height="15" fill={doll.hairColor} stroke="#000" strokeWidth="0.5" />
        </>
      )}
      
      {/* Hat */}
      {doll.hat.includes('hardhat') && (
        <path d="M 35 22 L 35 18 Q 50 12 65 18 L 65 22 Z" fill="#FF6B35" stroke="#000" strokeWidth="1" />
      )}
      {doll.hat.includes('baseball') && (
        <>
          <ellipse cx="50" cy="22" rx="12" ry="4" fill="#2E86AB" stroke="#000" strokeWidth="1" />
          <rect x="38" y="14" width="10" height="3" fill="#2E86AB" stroke="#000" strokeWidth="1" />
        </>
      )}
      {doll.hat.includes('beret') && (
        <ellipse cx="52" cy="18" rx="10" ry="6" fill="#A23B72" stroke="#000" strokeWidth="1" />
      )}
      
      {/* Glasses */}
      {doll.glasses.includes('safety') && (
        <>
          <circle cx="45" cy="30" r="4" fill="rgba(255,255,255,0.3)" stroke="#000" strokeWidth="1" />
          <circle cx="55" cy="30" r="4" fill="rgba(255,255,255,0.3)" stroke="#000" strokeWidth="1" />
          <line x1="49" y1="30" x2="51" y2="30" stroke="#000" strokeWidth="1" />
        </>
      )}
      {doll.glasses.includes('round') && (
        <>
          <circle cx="45" cy="30" r="3" fill="rgba(255,255,255,0.5)" stroke="#000" strokeWidth="1" />
          <circle cx="55" cy="30" r="3" fill="rgba(255,255,255,0.5)" stroke="#000" strokeWidth="1" />
          <line x1="48" y1="30" x2="52" y2="30" stroke="#000" strokeWidth="1" />
        </>
      )}
      
      {/* Eyes */}
      <circle cx="45" cy="30" r="1.5" fill="#000" />
      <circle cx="55" cy="30" r="1.5" fill="#000" />
      
      {/* Smile */}
      <path d="M 43 35 Q 50 37 57 35" stroke="#000" strokeWidth="1" fill="none" />
      
      {/* Body - shirt color */}
      <rect x="40" y="45" width="20" height="25" fill={getShirtColor(doll.shirt)} stroke="#000" strokeWidth="1" rx="2" />
      
      {/* Arms */}
      <g transform={`rotate(${leftArmAngle} 40 50)`}>
        <rect x="32" y="48" width="8" height="18" fill={doll.skin} stroke="#000" strokeWidth="1" rx="4" />
      </g>
      <g transform={`rotate(${-rightArmAngle} 60 50)`}>
        <rect x="60" y="48" width="8" height="18" fill={doll.skin} stroke="#000" strokeWidth="1" rx="4" />
      </g>
      {/* Measuring tape — shown when pose === 'measuring' */}
      {showPose === 'measuring' && (
        <line x1="25" y1="36" x2="75" y2="36" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 2" opacity="0.85" />
      )}
      
      {/* Tool in hand */}
      {doll.tool.includes('wrench') && (
        <rect x="62" y="62" width="8" height="3" fill="#888" stroke="#000" strokeWidth="0.5" rx="1" />
      )}
      {doll.tool.includes('hammer') && (
        <>
          <rect x="63" y="60" width="2" height="8" fill="#8B4513" stroke="#000" strokeWidth="0.5" />
          <rect x="61" y="58" width="6" height="3" fill="#888" stroke="#000" strokeWidth="0.5" />
        </>
      )}
      {doll.tool.includes('calculator') && (
        <rect x="62" y="62" width="6" height="8" fill="#333" stroke="#000" strokeWidth="0.5" rx="1" />
      )}
      
      {/* Pants */}
      <rect x="40" y="70" width="8" height="20" fill={getPantsColor(doll.pants)} stroke="#000" strokeWidth="1" rx="2" />
      <rect x="52" y="70" width="8" height="20" fill={getPantsColor(doll.pants)} stroke="#000" strokeWidth="1" rx="2" />
      
      {/* Shoes */}
      <ellipse cx="44" cy="92" rx="5" ry="3" fill={getShoesColor(doll.shoes)} stroke="#000" strokeWidth="1" />
      <ellipse cx="56" cy="92" rx="5" ry="3" fill={getShoesColor(doll.shoes)} stroke="#000" strokeWidth="1" />
      
      {/* Pet */}
      {doll.pet.includes('robot') && (
        <rect x="68" y="80" width="8" height="8" fill="#AAA" stroke="#000" strokeWidth="1" rx="1" />
      )}
      {doll.pet.includes('parrot') && (
        <>
          <circle cx="72" cy="82" r="4" fill="#FF4136" stroke="#000" strokeWidth="0.5" />
          <path d="M 74 80 L 76 78 L 75 80 Z" fill="#FFD700" stroke="#000" strokeWidth="0.5" />
        </>
      )}
      {doll.pet.includes('owl') && (
        <>
          <ellipse cx="72" cy="82" rx="4" ry="5" fill="#8B6914" stroke="#000" strokeWidth="0.5" />
          <circle cx="70" cy="81" r="1.5" fill="#FFF" stroke="#000" strokeWidth="0.5" />
          <circle cx="74" cy="81" r="1.5" fill="#FFF" stroke="#000" strokeWidth="0.5" />
        </>
      )}
    </svg>
  );
}

function getShirtColor(shirt: string): string {
  if (shirt.includes('blue')) return '#2E86AB';
  if (shirt.includes('red')) return '#E63946';
  if (shirt.includes('white') || shirt.includes('labcoat')) return '#F8F9FA';
  if (shirt.includes('gray')) return '#6C757D';
  if (shirt.includes('green')) return '#06A77D';
  if (shirt.includes('orange')) return '#FF6B35';
  return '#4ECDC4';
}

function getPantsColor(pants: string): string {
  if (pants.includes('khaki') || pants.includes('cargo')) return '#C9B79C';
  if (pants.includes('blue') || pants.includes('jeans')) return '#1A659E';
  if (pants.includes('gray') || pants.includes('slacks')) return '#6C757D';
  if (pants.includes('red')) return '#D62828';
  return '#8D99AE';
}

function getShoesColor(shoes: string): string {
  if (shoes.includes('brown')) return '#8B4513';
  if (shoes.includes('white')) return '#F8F9FA';
  if (shoes.includes('black')) return '#212529';
  return '#6C757D';
}
