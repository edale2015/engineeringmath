/** format.ts — Unit-formatting helpers shared across components.
 *
 * Kept in a separate module so component files that import these remain
 * compatible with Vite Fast Refresh (which requires component files to
 * export only React components or React-related values).
 */

/** Format a force value (N) as kN with 2 decimal places. */
export const kN = (n: number) => `${(Math.abs(n) / 1000).toFixed(2)} kN`;

/** Format a stress value (Pa) as MPa with 2 decimal places. */
export const MPa = (n: number) => `${(Math.abs(n) / 1e6).toFixed(2)} MPa`;

/** Format a value to 2 decimal places. */
export const f2 = (n: number) => n.toFixed(2);

/** Format an area (m²) as cm². */
export const cm2 = (m2: number) => `${(m2 * 1e4).toFixed(2)} cm²`;
