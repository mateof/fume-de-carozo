export interface Point {
  x: number;
  y: number;
}

export interface ScreenBox {
  left: number;
  top: number;
  right: number;
}

export function needsTurning(wantsLandscape: boolean, handheld: boolean, width: number, height: number): boolean {
  return wantsLandscape && handheld && height > width;
}

export function placeInside(box: ScreenBox, screen: Point, turned: boolean): Point {
  if (turned) return { x: screen.y - box.top, y: box.right - screen.x };
  return { x: screen.x - box.left, y: screen.y - box.top };
}
