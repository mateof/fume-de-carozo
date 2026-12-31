type Attributes = Record<string, string | boolean | undefined>;

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children);
  return node;
}

export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export function button(className: string, onPress: () => void, ...children: (Node | string)[]): HTMLButtonElement {
  const node = element('button', { type: 'button', class: className }, ...children);
  node.addEventListener('click', onPress);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

export function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

export const ICONS = {
  left: 'M15 4 7 12l8 8',
  right: 'm9 4 8 8-8 8',
  down: 'm4 8 8 8 8-8',
  pause: 'M8 5v14M16 5v14',
  drift: 'M4 19c5 0 6-3 7-7s3-7 9-7M4 13c3 0 4-1 5-4M12 20c4 0 5-2 6-6',
  turbo: 'M5 5l7 7-7 7M12 5l7 7-7 7',
  brake: 'M5 9h14M5 15h14',
  rescue: 'M5 12a7 7 0 1 0 2.5-5.4M5 4v4h4',
  wrong: 'M12 4v16M6 14l6 6 6-6',
  gas: 'M12 20V5M5 12l7-7 7 7',
  cross: 'M6 6l12 12M18 6 6 18',
  square: 'M6 6h12v12H6z',
  triangle: 'M12 5 20 19H4z',
  gust: 'M3 12h15M12 6l6 6-6 6M3 7h4M3 17h4',
  here: 'M5 8h14l-7 9z',
  circle: 'M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14z',
} as const;
