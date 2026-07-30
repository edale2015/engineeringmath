export interface AnimationCallbacks {
  update: (deltaTime: number) => void;
  render: () => void;
}

class AnimationEngine {
  private animationId: number | null = null;
  private callbacks: AnimationCallbacks | null = null;
  private lastTime: number = 0;
  private paused: boolean = false;
  private reducedMotion: boolean = false;

  startLoop(callbacks: AnimationCallbacks): void {
    this.callbacks = callbacks;
    this.lastTime = performance.now();
    this.paused = false;
    
    if (!this.animationId) {
      this.loop();
    }
  }

  stopLoop(): void {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    this.callbacks = null;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.lastTime = performance.now();
  }

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
  }

  private loop = (): void => {
    if (!this.callbacks) return;

    const currentTime = performance.now();
    let deltaTime = (currentTime - this.lastTime) / 1000;
    
    // Clamp delta time to prevent large jumps
    deltaTime = Math.min(deltaTime, 0.1);
    
    this.lastTime = currentTime;

    if (!this.paused && !this.reducedMotion && !document.hidden) {
      this.callbacks.update(deltaTime);
      this.callbacks.render();
    }

    this.animationId = requestAnimationFrame(this.loop);
  };
}

const animationEngine = new AnimationEngine();

export function startLoop(callbacks: AnimationCallbacks): void {
  animationEngine.startLoop(callbacks);
}

export function stopLoop(): void {
  animationEngine.stopLoop();
}

export function pause(): void {
  animationEngine.pause();
}

export function resume(): void {
  animationEngine.resume();
}

export function setReducedMotion(enabled: boolean): void {
  animationEngine.setReducedMotion(enabled);
}

export default animationEngine;
