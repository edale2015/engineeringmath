interface ForceArrowProps {
  x: number;
  y: number;
  magnitude: number;
  angle: number;
  label?: string;
  color?: string;
  scale?: number;
  /** When true the arrow pulses to draw the child's eye */
  pulse?: boolean;
}

export default function ForceArrow({
  x,
  y,
  magnitude,
  angle,
  label,
  color = '#FF6B35',
  scale = 1,
  pulse = false,
}: ForceArrowProps) {
  const length = magnitude * scale;
  const angleRad = (angle * Math.PI) / 180;
  
  const endX = x + length * Math.cos(angleRad);
  const endY = y + length * Math.sin(angleRad);
  
  // Arrowhead points
  const arrowSize = 8;
  const arrowAngle1 = angleRad + (5 * Math.PI) / 6;
  const arrowAngle2 = angleRad - (5 * Math.PI) / 6;
  
  const arrow1X = endX + arrowSize * Math.cos(arrowAngle1);
  const arrow1Y = endY + arrowSize * Math.sin(arrowAngle1);
  const arrow2X = endX + arrowSize * Math.cos(arrowAngle2);
  const arrow2Y = endY + arrowSize * Math.sin(arrowAngle2);

  return (
    <g className={`force-arrow${pulse ? ' force-pulse' : ''}`} data-testid={`force-arrow-${label || 'unlabeled'}`}>
      {/* Arrow shaft */}
      <line
        x1={x}
        y1={y}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
      />
      
      {/* Arrowhead */}
      <polygon
        points={`${endX},${endY} ${arrow1X},${arrow1Y} ${arrow2X},${arrow2Y}`}
        fill={color}
        stroke={color}
        strokeWidth="1"
      />
      
      {/* Label */}
      {label && (
        <text
          x={x + (length / 2) * Math.cos(angleRad)}
          y={y + (length / 2) * Math.sin(angleRad) - 8}
          fill={color}
          fontSize="12"
          fontWeight="bold"
          fontFamily="Space Mono, monospace"
          textAnchor="middle"
        >
          {label}
        </text>
      )}
    </g>
  );
}
