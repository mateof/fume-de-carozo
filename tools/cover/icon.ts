const SIZE = 512;
const COLUMNS = [
  { x: 96, color: '#ffc928', shine: '#ffe07a' },
  { x: 178, color: '#ffc928', shine: '#ffe07a' },
  { x: 260, color: '#ff9a2e', shine: '#ffc27c' },
  { x: 342, color: '#ff6a2b', shine: '#ffa074' },
];
const ROWS = [160, 268];
const KERNEL = { width: 72, height: 84, radius: 28 };
const SLANT = Math.tan((-9 * Math.PI) / 180);

function drawBackground(context: CanvasRenderingContext2D): void {
  const night = context.createLinearGradient(0, 0, SIZE, SIZE);
  night.addColorStop(0, '#0f3a44');
  night.addColorStop(1, '#06151a');
  context.fillStyle = night;
  context.fillRect(0, 0, SIZE, SIZE);
  const heat = context.createRadialGradient(370, 256, 20, 370, 256, 230);
  heat.addColorStop(0, 'rgba(255, 106, 43, 0.38)');
  heat.addColorStop(1, 'rgba(255, 106, 43, 0)');
  context.fillStyle = heat;
  context.fillRect(0, 0, SIZE, SIZE);
}

function drawKernel(context: CanvasRenderingContext2D, x: number, y: number, color: string, shine: string): void {
  const { width, height, radius } = KERNEL;
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fill();
  context.fillStyle = shine;
  context.beginPath();
  context.roundRect(x + 14, y + 11, width - 28, 18, 9);
  context.fill();
}

export function drawIcon(): void {
  const icon = document.querySelector<HTMLCanvasElement>('#icon');
  const save = document.querySelector<HTMLAnchorElement>('#save-icon');
  const context = icon?.getContext('2d', { alpha: false });
  if (!icon || !save || !context) throw new Error('The cover page has no icon');
  drawBackground(context);
  context.transform(1, 0, SLANT, 1, -SLANT * (SIZE / 2), 0);
  for (const { x, color, shine } of COLUMNS) for (const y of ROWS) drawKernel(context, x, y, color, shine);
  context.resetTransform();
  save.href = icon.toDataURL('image/png');
}
