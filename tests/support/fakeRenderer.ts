import { Texture } from 'three';

export class FakeRenderer {
  static latest: FakeRenderer;
  readonly info = { autoReset: true, render: { calls: 0, triangles: 0 }, reset() {} };
  readonly shadowMap = { type: 0, enabled: false };
  readonly exposures: number[] = [];
  toneMapping = 0;
  toneMappingExposure = 1;

  constructor() {
    FakeRenderer.latest = this;
  }

  render(): void {
    this.exposures.push(this.toneMappingExposure);
  }

  getPixelRatio(): number {
    return 1;
  }

  setPixelRatio(): void {}

  setSize(): void {}

  setRenderTarget(): void {}

  setClearColor(): void {}

  clear(): void {}

  readRenderTargetPixels(): void {}
}

export class FakeReflections {
  fromScene(): { texture: Texture } {
    return { texture: new Texture() };
  }

  dispose(): void {}
}

export class FakeComposer {
  readonly renderTarget1 = { samples: 0 };
  readonly renderTarget2 = { samples: 0 };

  addPass(): void {}

  setPixelRatio(): void {}

  setSize(): void {}

  render(): void {
    FakeRenderer.latest.render();
  }
}
