import { Color } from 'three';

export const PALETTE = {
  ink: 0x06151a,
  fog: 0x0d2a31,
  sea: 0x0a3138,
  foam: 0xeef3e6,
  maize: 0xffc928,
  ember: 0xff6a2b,
  port: 0xff3448,
  starboard: 0x24e08c,
  sodium: 0xffa64a,
  granite: 0x56686b,
  graniteDark: 0x35474b,
  asphalt: 0x3a4b52,
  concrete: 0x475a5c,
  grass: 0x2a5a45,
  sand: 0x6b6a55,
  wood: 0x7a4a2c,
  tile: 0x9c4a33,
  lime: 0xcfd8cf,
  leaf: 0x3f7566,
  leafPale: 0x5e9484,
  bark: 0x9aa294,
} as const;

export function linearColor(hex: number, scale = 1): Color {
  return new Color(hex).multiplyScalar(scale);
}
