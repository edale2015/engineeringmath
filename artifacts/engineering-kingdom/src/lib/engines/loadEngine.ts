import type { LoadActor } from '../stateStore';

class LoadEngine {
  private loads: Map<string, LoadActor> = new Map();
  private time: number = 0;

  addLoad(load: LoadActor): void {
    this.loads.set(load.id, load);
  }

  removeLoad(id: string): void {
    this.loads.delete(id);
  }

  getLoad(id: string): LoadActor | undefined {
    return this.loads.get(id);
  }

  getAllLoads(): LoadActor[] {
    return Array.from(this.loads.values());
  }

  clear(): void {
    this.loads.clear();
    this.time = 0;
  }

  update(deltaTime: number): void {
    this.time += deltaTime;

    this.loads.forEach((load) => {
      if (!load.active) return;

      switch (load.type) {
        case 'moving': {
          // Move load back and forth
          const speed = 50; // pixels per second
          const amplitude = 100;
          load.position.x = amplitude * Math.sin(this.time * speed / amplitude);
          break;
        }
        
        case 'oscillatory': {
          // Oscillating magnitude
          const frequency = 1; // Hz
          const baseMag = load.magnitude;
          load.magnitude = baseMag * (1 + 0.3 * Math.sin(2 * Math.PI * frequency * this.time));
          break;
        }

        case 'gust': {
          // Random gusts
          if (Math.random() < 0.01) {
            load.magnitude = load.magnitude * (0.5 + Math.random() * 1.5);
          }
          break;
        }

        case 'impact': {
          // Impulse that decays
          load.magnitude *= 0.95;
          if (load.magnitude < 1) {
            load.active = false;
          }
          break;
        }
      }
    });
  }

  computeResultant(loads?: LoadActor[]): { x: number; y: number } {
    const activeLoads = loads || this.getAllLoads();
    let fx = 0;
    let fy = 0;

    activeLoads.forEach((load) => {
      if (!load.active) return;

      const angleRad = (load.direction * Math.PI) / 180;
      fx += load.magnitude * Math.cos(angleRad);
      fy += load.magnitude * Math.sin(angleRad);
    });

    return { x: fx, y: fy };
  }
}

const loadEngine = new LoadEngine();

export function addLoad(load: LoadActor): void {
  loadEngine.addLoad(load);
}

export function removeLoad(id: string): void {
  loadEngine.removeLoad(id);
}

export function getLoad(id: string): LoadActor | undefined {
  return loadEngine.getLoad(id);
}

export function getAllLoads(): LoadActor[] {
  return loadEngine.getAllLoads();
}

export function clearLoads(): void {
  loadEngine.clear();
}

export function updateLoads(deltaTime: number): void {
  loadEngine.update(deltaTime);
}

export function computeResultant(loads?: LoadActor[]): { x: number; y: number } {
  return loadEngine.computeResultant(loads);
}

export default loadEngine;
