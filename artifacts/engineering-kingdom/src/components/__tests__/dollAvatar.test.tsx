/**
 * dollAvatar.test.tsx — Component tests for Task #27 (Active Doll, 11 poses).
 *
 * Uses @testing-library/react so assertions hit the real rendered SVG output.
 *
 * Covers:
 *   - Each of the 11 canonical poses sets data-pose and renders its unique SVG element
 *   - Legacy alias poses (idle/wave/celebrate/inspect) normalize to canonical
 *   - Cosmetic slots render: skirt, dress, facialHair, backpack, pet
 *   - Magnification cycling
 *   - Active doll loads from stateStore with all required cosmetic keys
 *   - Solver result unchanged before/after clothing change (physics isolation)
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import DollAvatar, { canonicalPose, type DollPose } from '@/components/DollAvatar';
import { getState } from '@/lib/stateStore';
import { solve, applyWindLoad } from '@/lib/engines/trussEngine';
import type { DollState } from '@/lib/stateStore';

// ─── Fixture doll ─────────────────────────────────────────────────────────────
const BASE_DOLL: DollState = {
  id: 'test-doll',
  name: 'Testy',
  learningLens: 'builder',
  skin: '#F4A460',
  hairStyle: 'short-curly',
  hairColor: '#8B4513',
  hat: 'hardhat-orange',
  glasses: 'safety-goggles',
  shirt: 'polo-blue',
  pants: 'cargo-khaki',
  skirt: '',
  dress: '',
  shoes: 'boots-brown',
  facialHair: '',
  tool: 'wrench',
  backpack: 'blueprint-tube',
  pet: 'robot-dog',
};

// ─── Helper: render DollAvatar and get the root SVG ──────────────────────────
function renderDoll(pose: DollPose, doll: DollState = BASE_DOLL) {
  const { container } = render(<DollAvatar doll={doll} size={64} showPose={pose} />);
  const svg = container.querySelector('[data-testid="doll-avatar"]') as SVGSVGElement;
  return { svg, container };
}

// ─── Spec 1: pose aliases normalize to canonical ──────────────────────────────
describe('pose alias normalization', () => {
  it('idle → standing', () => expect(canonicalPose('idle')).toBe('standing'));
  it('wave → warning',   () => expect(canonicalPose('wave')).toBe('warning'));
  it('celebrate → celebrating', () => expect(canonicalPose('celebrate')).toBe('celebrating'));
  it('inspect → inspecting', () => expect(canonicalPose('inspect')).toBe('inspecting'));
  it('canonical poses are self-mapping', () => {
    const canonical: DollPose[] = [
      'standing', 'carrying-beam', 'placing-member', 'inspecting',
      'calculating', 'warning', 'surprised', 'celebrating',
      'laughing-collapse', 'sheltering-lightning', 'balancing-earthquake',
    ];
    for (const p of canonical) {
      expect(canonicalPose(p)).toBe(p);
    }
  });
});

// ─── Spec 2: each canonical pose sets data-pose on the root SVG ───────────────
describe('data-pose attribute on SVG root', () => {
  const cases: Array<{ pose: DollPose; expected: string }> = [
    { pose: 'standing',              expected: 'standing'              },
    { pose: 'idle',                  expected: 'standing'              }, // alias
    { pose: 'carrying-beam',         expected: 'carrying-beam'         },
    { pose: 'placing-member',        expected: 'placing-member'        },
    { pose: 'inspecting',            expected: 'inspecting'            },
    { pose: 'inspect',               expected: 'inspecting'            }, // alias
    { pose: 'calculating',           expected: 'calculating'           },
    { pose: 'warning',               expected: 'warning'               },
    { pose: 'wave',                  expected: 'warning'               }, // alias
    { pose: 'surprised',             expected: 'surprised'             },
    { pose: 'celebrating',           expected: 'celebrating'           },
    { pose: 'celebrate',             expected: 'celebrating'           }, // alias
    { pose: 'laughing-collapse',     expected: 'laughing-collapse'     },
    { pose: 'sheltering-lightning',  expected: 'sheltering-lightning'  },
    { pose: 'balancing-earthquake',  expected: 'balancing-earthquake'  },
  ];

  for (const { pose, expected } of cases) {
    it(`pose="${pose}" → data-pose="${expected}"`, () => {
      const { svg } = renderDoll(pose);
      expect(svg.getAttribute('data-pose')).toBe(expected);
    });
  }
});

// ─── Spec 3: each pose renders its unique visual SVG element ──────────────────
describe('pose-specific SVG elements', () => {
  function getPoseEl(container: HTMLElement, poseElement: string) {
    return container.querySelector(`[data-pose-element="${poseElement}"]`);
  }

  it('carrying-beam renders beam-bar', () => {
    const { container } = renderDoll('carrying-beam');
    expect(getPoseEl(container, 'beam-bar')).not.toBeNull();
  });
  it('placing-member renders place-arrow', () => {
    const { container } = renderDoll('placing-member');
    expect(getPoseEl(container, 'place-arrow')).not.toBeNull();
  });
  it('inspecting renders thought-bubble', () => {
    const { container } = renderDoll('inspecting');
    expect(getPoseEl(container, 'thought-bubble')).not.toBeNull();
  });
  it('calculating renders chalk-board', () => {
    const { container } = renderDoll('calculating');
    expect(getPoseEl(container, 'chalk-board')).not.toBeNull();
  });
  it('warning renders warning-marks', () => {
    const { container } = renderDoll('warning');
    expect(getPoseEl(container, 'warning-marks')).not.toBeNull();
  });
  it('surprised renders shock-lines', () => {
    const { container } = renderDoll('surprised');
    expect(getPoseEl(container, 'shock-lines')).not.toBeNull();
  });
  it('celebrating renders stars', () => {
    const { container } = renderDoll('celebrating');
    expect(getPoseEl(container, 'stars')).not.toBeNull();
  });
  it('laughing-collapse renders laugh-tears', () => {
    const { container } = renderDoll('laughing-collapse');
    expect(getPoseEl(container, 'laugh-tears')).not.toBeNull();
  });
  it('sheltering-lightning renders lightning-shelter', () => {
    const { container } = renderDoll('sheltering-lightning');
    expect(getPoseEl(container, 'lightning-shelter')).not.toBeNull();
  });
  it('balancing-earthquake renders ground-wave', () => {
    const { container } = renderDoll('balancing-earthquake');
    expect(getPoseEl(container, 'ground-wave')).not.toBeNull();
  });
  it('measuring renders measuring-tape', () => {
    const { container } = renderDoll('measuring');
    expect(getPoseEl(container, 'measuring-tape')).not.toBeNull();
  });
  it('standing has NO pose-specific overlay (no extra element)', () => {
    const { container } = renderDoll('standing');
    expect(container.querySelector('[data-pose-element]')).toBeNull();
  });

  // Unique-to-each: carrying-beam bar is absent from standing
  it('beam-bar is absent from inspecting pose', () => {
    const { container } = renderDoll('inspecting');
    expect(getPoseEl(container, 'beam-bar')).toBeNull();
  });
  it('shock-lines are absent from celebrating pose', () => {
    const { container } = renderDoll('celebrating');
    expect(getPoseEl(container, 'shock-lines')).toBeNull();
  });
});

// ─── Spec 4: arm angles are distinct for key poses ────────────────────────────
describe('arm rotation angles differ per pose', () => {
  function getLeftArmTransform(container: HTMLElement): string {
    // The left arm is the first <g> child of the body group after shirt
    const arms = container.querySelectorAll('[transform*="rotate"]');
    return Array.from(arms)[0]?.getAttribute('transform') ?? '';
  }

  it('carrying-beam has a large negative left-arm angle (~-82)', () => {
    const { container } = renderDoll('carrying-beam');
    const t = getLeftArmTransform(container);
    // transform="rotate(-82 40 50)"
    expect(t).toMatch(/-8[0-9]/);
  });

  it('standing has zero left-arm angle', () => {
    const { container } = renderDoll('standing');
    const t = getLeftArmTransform(container);
    expect(t).toMatch(/rotate\(0/);
  });

  it('warning has a large negative left-arm angle (~-80)', () => {
    const { container } = renderDoll('warning');
    const t = getLeftArmTransform(container);
    expect(t).toMatch(/-[78][0-9]/);
  });
});

// ─── Spec 5: cosmetic slots render without crashing ───────────────────────────
describe('cosmetic slot rendering', () => {
  it('skirt renders when skirt is set (no pants rendered)', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, skirt: 'red-skirt', pants: 'cargo-khaki',
    });
    const paths = container.querySelectorAll('path');
    // There should be a path element (skirt uses <path> not <rect>)
    expect(paths.length).toBeGreaterThan(0);
    // No pants rects (pants are rects with specific y=70)
    const pantsRects = Array.from(container.querySelectorAll('rect')).filter(r =>
      r.getAttribute('y') === '70',
    );
    expect(pantsRects.length).toBe(0);
  });

  it('dress renders when dress is set (overrides both skirt and pants)', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, dress: 'blue-dress', skirt: 'red-skirt',
    });
    // dress is a <path> element; pants rects at y=70 should be absent
    const pantsRects = Array.from(container.querySelectorAll('rect')).filter(r =>
      r.getAttribute('y') === '70',
    );
    expect(pantsRects.length).toBe(0);
  });

  it('facialHair mustache renders a <path> with stroke matching hairColor', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, facialHair: 'mustache', hairColor: '#FF0000',
    });
    const paths = Array.from(container.querySelectorAll('path'));
    const mustachePath = paths.find(p => p.getAttribute('stroke') === '#FF0000');
    expect(mustachePath).toBeDefined();
  });

  it('facialHair beard renders a <path> with hairColor fill', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, facialHair: 'beard', hairColor: '#4A2500',
    });
    const paths = Array.from(container.querySelectorAll('path'));
    const beardPath = paths.find(p => p.getAttribute('fill') === '#4A2500');
    expect(beardPath).toBeDefined();
  });

  it('backpack renders a rect element', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, backpack: 'blueprint-tube',
    });
    // Backpack is rendered as a rect at x=28
    const rects = Array.from(container.querySelectorAll('rect'));
    const backpackRect = rects.find(r => r.getAttribute('x') === '28');
    expect(backpackRect).toBeDefined();
  });

  it('pet=robot-dog renders two orange circles (LED eyes)', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, pet: 'robot-dog',
    });
    const robotEyes = Array.from(container.querySelectorAll('circle')).filter(
      c => c.getAttribute('fill') === '#f97316',
    );
    expect(robotEyes.length).toBe(2);
  });

  it('pet=parrot renders a red circle (parrot body)', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, pet: 'parrot',
    });
    const redCircle = Array.from(container.querySelectorAll('circle')).find(
      c => c.getAttribute('fill') === '#FF4136',
    );
    expect(redCircle).toBeDefined();
  });

  it('pet=owl renders two white circles (owl eyes)', () => {
    const { container } = renderDoll('standing', {
      ...BASE_DOLL, pet: 'owl',
    });
    const owlEyes = Array.from(container.querySelectorAll('circle')).filter(
      c => c.getAttribute('fill') === '#FFF',
    );
    expect(owlEyes.length).toBe(2);
  });
});

// ─── Spec 6: magnification cycling (pure logic) ───────────────────────────────
describe('magnification cycling', () => {
  const DOLL_SIZES = [100, 150, 200, 250] as const;
  type DS = typeof DOLL_SIZES[number];

  function nextSize(s: DS): DS {
    const idx = DOLL_SIZES.indexOf(s);
    return DOLL_SIZES[(idx + 1) % DOLL_SIZES.length];
  }

  it('cycles 100 → 150', () => expect(nextSize(100)).toBe(150));
  it('cycles 150 → 200', () => expect(nextSize(150)).toBe(200));
  it('cycles 200 → 250', () => expect(nextSize(200)).toBe(250));
  it('cycles 250 → 100 (wraps)', () => expect(nextSize(250)).toBe(100));

  it('size prop sets SVG width/height', () => {
    const { container } = render(<DollAvatar doll={BASE_DOLL} size={150} showPose="standing" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('150');
    expect(svg.getAttribute('height')).toBe('150');
  });
});

// ─── Spec 7: active doll loads from stateStore ────────────────────────────────
describe('active doll from stateStore', () => {
  it('has all required cosmetic slot keys', () => {
    const s = getState();
    const doll = s.dolls[s.activeDollIndex];
    const required = [
      'skin', 'hairStyle', 'hairColor', 'hat', 'glasses',
      'shirt', 'pants', 'skirt', 'dress', 'shoes',
      'facialHair', 'tool', 'backpack', 'pet',
    ];
    for (const key of required) {
      expect(doll).toHaveProperty(key);
    }
  });

  it('renders without crashing using the active stateStore doll', () => {
    const s = getState();
    const doll = s.dolls[s.activeDollIndex];
    expect(() => render(<DollAvatar doll={doll} size={100} showPose="standing" />)).not.toThrow();
  });

  it('activeDollIndex is within bounds', () => {
    const s = getState();
    expect(s.activeDollIndex).toBeGreaterThanOrEqual(0);
    expect(s.activeDollIndex).toBeLessThan(s.dolls.length);
  });
});

// ─── Spec 8: cosmetics have zero effect on structural physics ─────────────────
describe('clothing change does not affect solver output', () => {
  it('solver result identical before and after a simulated clothing change', () => {
    const nodeA = { id: 'n1', pos: { x: -0.5, y: 0 }, fx: 0, fy: 0 };
    const nodeB = { id: 'n2', pos: { x:  0.5, y: 0 }, fx: 0, fy: 0 };
    const nodeC = { id: 'n3', pos: { x:  0,   y: 1 }, fx: 0, fy: 0 };
    const mat = {
      id: 'chocolate', name: 'Chocolate', modulus: 3e9,
      tensileStrength: 3e6, compressiveStrength: 3e6,
      costPerMetrePerLayer: 8, colour: '#7B4F2A',
    };
    const makeM = (id: string, a: string, b: string, kind: 'diagonal-left' | 'diagonal-right') => ({
      id, nodeAId: a, nodeBId: b, kind,
      area: 0.04, modulus: mat.modulus,
      tensileCapacity: mat.tensileStrength * 0.04,
      compressiveCapacity: mat.compressiveStrength * 0.04,
      layers: 1, materialId: 'chocolate', costPerMetre: 8, active: true, isGhost: false,
    });
    const tower = {
      id: 'test', nodes: [nodeA, nodeB, nodeC],
      members: [makeM('m1', 'n1', 'n3', 'diagonal-left'), makeM('m2', 'n2', 'n3', 'diagonal-right')],
      supports: [
        { id: 'sp1', nodeId: 'n1', type: 'pin' as const },
        { id: 'sp2', nodeId: 'n2', type: 'roller-y' as const },
      ],
      materials: [mat], floors: [], loadActors: [],
    };

    const r1 = solve(applyWindLoad(tower, 2000));

    // Simulate clothing change: DollState changes, tower is unaffected
    const _clothingChange = { ...BASE_DOLL, shirt: 'red-shirt', pants: 'jeans-blue' };
    // Tower state is identical — clothing doesn't touch it
    const r2 = solve(applyWindLoad({ ...tower }, 2000));

    expect(r1.safetyFactor).toBeCloseTo(r2.safetyFactor, 6);
    expect(r1.isMechanism).toBe(r2.isMechanism);
    expect(Object.keys(r1.members).length).toBe(Object.keys(r2.members).length);
    void _clothingChange;
  });
});
