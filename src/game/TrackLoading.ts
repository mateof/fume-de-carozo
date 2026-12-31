const LONGEST_TURN = 24;
const SHOWN_AFTER = 0.3;

export class TrackLoading {
  progress = 0;
  failed = false;
  private waited = 0;

  constructor(private readonly steps: Generator<number, void>) {}

  get visible(): boolean {
    return this.failed || this.waited >= SHOWN_AFTER;
  }

  advance(elapsed: number): boolean {
    this.waited += elapsed;
    if (this.failed) return false;
    const start = performance.now();
    try {
      do {
        const step = this.steps.next();
        if (step.done) return true;
        this.progress = step.value;
      } while (performance.now() - start < LONGEST_TURN);
    } catch (error) {
      this.failed = true;
      console.error('The track could not be prepared', error);
    }
    return false;
  }

  cancel(): void {
    this.steps.return();
  }
}
