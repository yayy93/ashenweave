// Collision queries against a CollisionMap. Plain TypeScript only.

import type { CollisionMap, CollisionShape } from "./WorldMap.js";

// Whether a point (grid units) is blocked: outside the map, on a blocked
// tile, or strictly inside a collision shape. Players are points; obstacle
// sizes already include the space a character takes up.
export function isBlocked(map: CollisionMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) {
    return true;
  }

  const tile = Math.floor(y) * map.width + Math.floor(x);
  if (map.blockedTiles[tile]) return true;

  for (const index of map.shapeIndex[tile]) {
    if (insideShape(map.shapes[index], x, y)) return true;
  }
  return false;
}

export function insideShape(shape: CollisionShape, x: number, y: number): boolean {
  switch (shape.kind) {
    case "circle":
      return Math.hypot(shape.cx - x, shape.cy - y) < shape.r;
    case "ellipse": {
      const dx = (x - shape.cx) / shape.rx;
      const dy = (y - shape.cy) / shape.ry;
      return dx * dx + dy * dy < 1;
    }
    case "rect":
      return x > shape.x && x < shape.x + shape.width && y > shape.y && y < shape.y + shape.height;
    case "polygon":
      return insidePolygon(shape.points, x, y);
  }
}

// Even-odd rule.
function insidePolygon(points: { x: number; y: number }[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function shapeBounds(shape: CollisionShape): { minX: number; minY: number; maxX: number; maxY: number } {
  switch (shape.kind) {
    case "circle":
      return { minX: shape.cx - shape.r, minY: shape.cy - shape.r, maxX: shape.cx + shape.r, maxY: shape.cy + shape.r };
    case "ellipse":
      return { minX: shape.cx - shape.rx, minY: shape.cy - shape.ry, maxX: shape.cx + shape.rx, maxY: shape.cy + shape.ry };
    case "rect":
      return { minX: shape.x, minY: shape.y, maxX: shape.x + shape.width, maxY: shape.y + shape.height };
    case "polygon":
      return {
        minX: Math.min(...shape.points.map((p) => p.x)),
        minY: Math.min(...shape.points.map((p) => p.y)),
        maxX: Math.max(...shape.points.map((p) => p.x)),
        maxY: Math.max(...shape.points.map((p) => p.y)),
      };
  }
}

// Lists, for every tile, the shapes that overlap it, so isBlocked() only
// tests nearby shapes however large the map gets.
export function buildShapeIndex(width: number, height: number, shapes: CollisionShape[]): number[][] {
  const index: number[][] = Array.from({ length: width * height }, () => []);
  shapes.forEach((shape, i) => {
    const b = shapeBounds(shape);
    const x0 = Math.max(0, Math.floor(b.minX));
    const y0 = Math.max(0, Math.floor(b.minY));
    const x1 = Math.min(width - 1, Math.floor(b.maxX));
    const y1 = Math.min(height - 1, Math.floor(b.maxY));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) index[y * width + x].push(i);
    }
  });
  return index;
}

// A short fingerprint of the collision data, so a client can tell whether
// its copy of a map matches the server's.
export function collisionFingerprint(map: CollisionMap): string {
  const text = JSON.stringify([map.width, map.height, Array.from(map.blockedTiles), map.shapes]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
