import { createFinale, type Sound } from './finaleArt';

export type PosterFrame = {
  canvas?: OffscreenCanvas;
  width: number;
  height: number;
  density: number;
  time: number;
  sound: Sound;
};

let scene: ReturnType<typeof createFinale>;
let width = 0, height = 0, density = 0;

self.onmessage = ({ data }: MessageEvent<PosterFrame>) => {
  if (data.canvas) scene = createFinale(data.canvas);
  if (width !== data.width || height !== data.height || density !== data.density) {
    width = data.width;
    height = data.height;
    density = data.density;
    scene.resize(width, height, density);
  }
  scene.draw(data.time, data.sound);
  self.postMessage({ beat: scene.beat, bass: scene.bass });
};
