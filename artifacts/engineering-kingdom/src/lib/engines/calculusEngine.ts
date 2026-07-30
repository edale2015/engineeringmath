export function derivative(f: (x: number) => number, x: number, dx: number = 0.001): number {
  return (f(x + dx) - f(x - dx)) / (2 * dx);
}

export function integral(f: (x: number) => number, a: number, b: number, n: number = 100): number {
  const width = (b - a) / n;
  let sum = 0;

  for (let i = 0; i < n; i++) {
    const x = a + (i + 0.5) * width;
    sum += f(x) * width;
  }

  return sum;
}

export function partialDerivative(
  f: (vars: Record<string, number>) => number,
  vars: Record<string, number>,
  varName: string,
  dx: number = 0.001
): number {
  const varsPlus = { ...vars, [varName]: vars[varName] + dx };
  const varsMinus = { ...vars, [varName]: vars[varName] - dx };
  
  return (f(varsPlus) - f(varsMinus)) / (2 * dx);
}

export function secondDerivative(f: (x: number) => number, x: number, dx: number = 0.001): number {
  const fPrime = (x: number) => derivative(f, x, dx);
  return derivative(fPrime, x, dx);
}

export default {
  derivative,
  integral,
  partialDerivative,
  secondDerivative,
};
