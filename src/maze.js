// Фиксированный лабиринт из дизайн-документа. # — стена, . — коридор.
const LAYOUT = [
  '##########################################',
  '######.....#.......#.....#.......#...#####',
  '######.#.#.#.###.#.###.#.#.#.#####.#.#####',
  '######...#.#.#...#...#.#...#.......#.#####',
  '####.#####.###.#####...#############.#####',
  '####...#.#.....#.....#...#.#.....#...#####',
  '####.#.#.#######.#######.#.#.#.###.#.#####',
  '####.#.#.....#...#.......#...#.#...#.#####',
  '####.#.###.###.###.#########.#.#.###.#####',
  '####.#.....#...#...........#.#.#.#...#####',
  '####.#######.#####.#######.###.#.#.#######',
  '####.......#.#...#.#...#.#.#...#.#...#####',
  '####.#####.#.#.#.###.#.#.#.#.###.###.#####',
  '####...#...#...#.....#.#.....#...#.#.#####',
  '######.#.#############.###.###.###.#.#####',
  '####...#.....#.......#...#.#...#...#.#####',
  '####.#######.#.###.#####.###.###.#.#.#####',
  '####.......#.....#...............#...#####',
  '##########################################',
];
export const CELL = 32;
export const PLAYER_RADIUS = CELL / 6;
const EPSILON = 1e-9;

function pointRectDistanceSquared(point, rect) {
  const x = Math.max(rect.x, Math.min(point.x, rect.x + rect.width));
  const y = Math.max(rect.y, Math.min(point.y, rect.y + rect.height));
  return (point.x - x) ** 2 + (point.y - y) ** 2;
}

// Ранний момент касания: грани прямоугольника и круглые области у углов.
export function sweepCircleRect(from, to, radius, rect) {
  if (pointRectDistanceSquared(from, rect) <= radius * radius + EPSILON) return 0;
  const dx = to.x - from.x, dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < EPSILON) return null;
  let first = Infinity;
  const accept = (t) => {
    if (t >= -EPSILON && t <= 1 + EPSILON) first = Math.min(first, Math.max(0, t));
  };
  const left = rect.x, right = rect.x + rect.width, top = rect.y, bottom = rect.y + rect.height;
  if (Math.abs(dx) > EPSILON) {
    for (const x of [left - radius, right + radius]) {
      const t = (x - from.x) / dx, y = from.y + dy * t;
      if (y >= top - EPSILON && y <= bottom + EPSILON) accept(t);
    }
  }
  if (Math.abs(dy) > EPSILON) {
    for (const y of [top - radius, bottom + radius]) {
      const t = (y - from.y) / dy, x = from.x + dx * t;
      if (x >= left - EPSILON && x <= right + EPSILON) accept(t);
    }
  }
  for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
    const ox = from.x - x, oy = from.y - y;
    const b = 2 * (ox * dx + oy * dy), c = ox * ox + oy * oy - radius * radius;
    const discriminant = b * b - 4 * lengthSquared * c;
    if (discriminant >= -EPSILON) accept((-b - Math.sqrt(Math.max(0, discriminant))) / (2 * lengthSquared));
  }
  return Number.isFinite(first) ? Math.min(1, first) : null;
}

export class Maze {
  constructor() {
    // Редактируемые строки карты дополняются справа стенами до общей ширины.
    const columns = Math.max(...LAYOUT.map((row) => row.length));
    this.grid = LAYOUT.map((row) => [...row.padEnd(columns, '#')]);
    this.columns = this.grid[0].length;
    this.rows = this.grid.length;
    this.width = this.columns * CELL;
    this.height = this.rows * CELL;
    this.radius = PLAYER_RADIUS;
    this.walls = [];
    for (let y = 0; y < this.rows; y++) {
      if (this.grid[y].length !== this.columns) throw new Error('Неверная ширина лабиринта');
      for (let x = 0; x < this.columns; x++) {
        if (this.grid[y][x] === '#') this.walls.push({ x: x * CELL, y: y * CELL, width: CELL, height: CELL });
      }
    }
    this.startZone = this.findFreeZone({ x: 0, y: 0 });
    this.finishZone = this.findFreeZone({ x: this.width, y: this.height });
    this.start = { x: this.startZone.x + CELL / 2, y: this.startZone.y + CELL / 2 };
  }
  // Ближайшая к точке свободная клетка, в центре которой круг не касается стен.
  findFreeZone(point) {
    let nearest = null, distance = Infinity;
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        if (this.grid[row][column] !== '.') continue;
        const center = { x: (column + .5) * CELL, y: (row + .5) * CELL };
        if (this.sweep(center, center)) continue;
        const current = Math.hypot(center.x - point.x, center.y - point.y);
        if (current < distance) {
          distance = current;
          nearest = { x: column * CELL, y: row * CELL, width: CELL, height: CELL };
        }
      }
    }
    if (!nearest) throw new Error('В лабиринте нет свободной клетки для круга');
    return nearest;
  }
  sweep(from, to) {
    const r = this.radius;
    const minX = Math.min(from.x, to.x) - r, maxX = Math.max(from.x, to.x) + r;
    const minY = Math.min(from.y, to.y) - r, maxY = Math.max(from.y, to.y) + r;
    let first = Infinity;
    for (const wall of this.walls) {
      if (wall.x > maxX || wall.x + wall.width < minX || wall.y > maxY || wall.y + wall.height < minY) continue;
      const t = sweepCircleRect(from, to, r, wall);
      if (t !== null) first = Math.min(first, t);
    }
    if (!Number.isFinite(first)) return null;
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const safeT = Math.max(0, first - .05 / Math.max(distance, .05));
    return { time: first, position: { x: from.x + (to.x - from.x) * safeT, y: from.y + (to.y - from.y) * safeT } };
  }
  atFinish(point) {
    const z = this.finishZone, r = this.radius;
    return point.x - r >= z.x && point.y - r >= z.y && point.x + r <= z.x + z.width && point.y + r <= z.y + z.height;
  }
}
