/** The corners of a shape: top left, top right, bottom right, bottom left, as x and y in turn. */
export type Quad = [number, number, number, number, number, number, number, number];
export type Box = {
  row: number;
  column: number;
  /** One for each line of writing. Empty when there is nothing in the box. */
  lines: { quad: Quad; /** White writing on a dark box. */ light: boolean }[];
};
export type Picture = { width: number; height: number; /** 0 is black. */ grey: Uint8Array };
/** `top` is where the table starts, as writing above it can say which week it is. */
export type Grid = { rows: number; columns: number; boxes: Box[]; top: number };

/** Half the size, which is plenty for finding lines and much quicker. */
function halve({ width, height, grey }: Picture): Picture {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0, a = y * 2 * width; x < w; x++, i++, a += 2)
      out[i] = (grey[a]! + grey[a + 1]! + grey[a + width]! + grey[a + width + 1]!) >> 2;
  }
  return { width: w, height: h, grey: out };
}

/** Points along a line in the picture, from one end to the other. */
type Stroke = { points: Point[] };

/** How far to each side to look when deciding if something is a thin line. */
const SIDE = 3;
/** Breaks this long in a line are ignored. */
const BREAK = 3;
/** Dark lines, white lines, or places where one colour meets another. */
type Look = 'dark' | 'light' | 'edge';
/** Finds thin lines that go across the picture, or with `turned`, down it. */
function findStrokes({ width, height, grey }: Picture, turned: boolean, look: Look, by: number) {
  const [long, wide] = turned ? [height, width] : [width, height];
  const [along, across] = turned ? [width, 1] : [1, width];
  const sign = look === 'light' ? -1 : 1;
  const runs: { start: number; end: number; y: number; parent: number }[] = [];
  const find = (i: number): number => {
    let at = i;
    while (runs[at]!.parent !== at) at = runs[at]!.parent = runs[runs[at]!.parent]!.parent;
    return at;
  };
  let [above, first] = [0, 0];
  const add = (start: number, end: number, y: number) => {
    const own = runs.length;
    runs.push({ start, end, y, parent: own });
    while (above < first && runs[above]!.end + BREAK <= start) above++;
    for (let i = above; i < first && runs[i]!.start < end + BREAK; i++) {
      const [a, b] = [find(i), find(own)];
      if (a !== b) runs[Math.max(a, b)]!.parent = Math.min(a, b);
    }
  };
  for (let y = SIDE; y < wide - SIDE; y++) {
    above = first;
    first = runs.length;
    let [start, end] = [-1, -1];
    const offset = SIDE * across;
    for (let x = 0, i = y * across; x < long; x++, i += along) {
      if (look === 'edge') {
        const change = Math.abs(grey[i + across]! - grey[i - across]!);
        if (change < by * 2) continue;
        // Only the sharpest part, so that the edge is thin.
        if (change < Math.abs(grey[i]! - grey[i - across * 2]!)) continue;
        if (change <= Math.abs(grey[i + across * 2]! - grey[i]!)) continue;
      } else {
        const limit = grey[i]! * sign + by;
        if (grey[i - offset]! * sign < limit || grey[i + offset]! * sign < limit) continue;
      }
      if (start >= 0 && x - end > BREAK) {
        add(start, end, y);
        start = -1;
      }
      if (start < 0) start = x;
      end = x + 1;
    }
    if (start >= 0) add(start, end, y);
  }
  const shapes = new Map<number, number[]>();
  for (let i = 0; i < runs.length; i++) {
    const shape = find(i);
    const list = shapes.get(shape);
    if (list) list.push(i);
    else shapes.set(shape, [i]);
  }
  const strokes: Stroke[] = [];
  const least = 14;
  for (const list of shapes.values()) {
    const from = list.reduce((least, i) => Math.min(least, runs[i]!.start), Infinity);
    const to = list.reduce((most, i) => Math.max(most, runs[i]!.end), 0);
    if (to - from < least) continue;
    // The middle of the line every few pixels. Writing is much thicker than a line, so it is left.
    const step = 4;
    const size = Math.ceil((to - from) / step);
    const [sums, counts] = [new Float64Array(size), new Float64Array(size)];
    for (const i of list) {
      const { start, end, y } = runs[i]!;
      for (let x = start; x < end; x++) {
        const at = ((x - from) / step) | 0;
        sums[at]! += y;
        counts[at]!++;
      }
    }
    const thick = counts.reduce((sum, count) => sum + count, 0) / (to - from);
    if (thick > 4.5) continue;
    const points: Point[] = [];
    for (let at = 0; at < size; at++) {
      if (counts[at] === 0) continue;
      const [x, y] = [from + (at + 0.5) * step, sums[at]! / counts[at]!];
      // Back to the full size.
      points.push(turned ? [y * 2 + 1, x * 2 + 1] : [x * 2 + 1, y * 2 + 1]);
    }
    // Writing goes up and down. A line hardly bends at all.
    const of = (point: Point) => (turned ? point[0] : point[1]);
    const bends = points
      .slice(2)
      .map((point, i) => Math.abs(of(point) - 2 * of(points[i + 1]!) + of(points[i]!)));
    const rough = bends.reduce((sum, bend) => sum + Math.min(bend, 4), 0) / bends.length;
    if (rough < 1.7) strokes.push({ points });
  }
  return strokes;
}

/** Maps a tilted table onto a flat one, using all its lines. */
function flatten(across: Stroke[], down: Stroke[]): Matrix {
  const points = [...across, ...down].flatMap((stroke) => stroke.points);
  const mean = (i: 0 | 1) => points.reduce((sum, point) => sum + point[i], 0) / points.length;
  const [x, y] = [mean(0), mean(1)];
  const size = Math.max(...points.map((point) => Math.abs(point[0] - x)));
  const near = ([a, b]: Point): Three => [(a - x) / size, (b - y) / size, 1];
  // Longer lines give a better direction, so they count for more.
  const edges = (strokes: Stroke[]) =>
    strokes.map(({ points: own }) => {
      const quarter = Math.max(1, own.length >> 2);
      const at = (part: Point[]): Point => [
        part.reduce((sum, point) => sum + point[0], 0) / part.length,
        part.reduce((sum, point) => sum + point[1], 0) / part.length,
      ];
      return cross(near(at(own.slice(0, quarter))), near(at(own.slice(-quarter))));
    });
  const [level, upright] = [meetingPoint(edges(across)), meetingPoint(edges(down))];
  const centre: Three = [0, 0, 1];
  const far = unit(cross(level, upright));
  // Each grows from left to right, or from top to bottom.
  const grows = (line: Three, i: 0 | 1): Three => {
    const turn = line[i] * far[2] < 0 ? -1 : 1;
    return [line[0] * turn, line[1] * turn, line[2] * turn];
  };
  const rows: Three[] = [
    grows(unit(cross(upright, centre)), 0),
    grows(unit(cross(level, centre)), 1),
    far,
  ];
  // Back to pixels.
  return rows.map(([a, b, c]) => [a / size, b / size, c - (a * x + b * y) / size]) as Matrix;
}

/** One line of the table: where it is, and which parts of it can be seen. */
type Rule = { at: number; parts: { from: number; to: number }[]; points: Point[] };
function rulesOf(strokes: Stroke[], flat: Matrix, turned: boolean, apart: number): Rule[] {
  const [a, b] = turned ? ([1, 0] as const) : ([0, 1] as const);
  const placed = strokes
    .map(({ points }) => {
      const moved = points.map((point) => move(flat, point));
      const spread = moved.map((point) => point[a]);
      const part = { from: Math.min(...spread), to: Math.max(...spread) };
      return { at: middle(moved.map((point) => point[b])), part, points };
    })
    .sort((one, two) => one.at - two.at);
  const rules: Rule[] = [];
  for (const { at, part, points } of placed) {
    const last = rules.at(-1);
    if (last && at - last.at <= apart) {
      const size = (rule: Point[]) => rule.length;
      const total = size(last.points) + points.length;
      last.at = (last.at * size(last.points) + at * points.length) / total;
      last.parts.push(part);
      last.points.push(...points);
    } else rules.push({ at, parts: [part], points: [...points] });
  }
  rules.forEach(({ parts }) => parts.sort((one, two) => one.from - two.from));
  return rules;
}
/** How much of a line can be seen between two places, from 0 to 1. Its parts must be in order. */
function seenBetween(rule: Rule, from: number, to: number): number {
  let [sum, reached] = [0, from];
  for (const part of rule.parts) {
    const [start, end] = [Math.max(part.from, reached), Math.min(part.to, to)];
    if (end <= start) continue;
    sum += end - start;
    reached = end;
  }
  return sum / (to - from);
}

const between = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const cornersOf = (quad: Quad): Point[] => [0, 2, 4, 6].map((i) => [quad[i]!, quad[i + 1]!]);
const middle = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1]!;

type Point = [number, number];
type Three = [number, number, number];
type Matrix = [Three, Three, Three];

const cross = (a: Three, b: Three): Three => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Three, b: Three) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Three): Three => {
  const size = Math.hypot(...a);
  return [a[0] / size, a[1] / size, a[2] / size];
};
function inverse([a, b, c]: Matrix): Matrix {
  const [x, y, z] = [cross(b, c), cross(c, a), cross(a, b)];
  const size = dot(a, x);
  const row = (i: 0 | 1 | 2): Three => [x[i] / size, y[i] / size, z[i] / size];
  return [row(0), row(1), row(2)];
}
const move = (matrix: Matrix, [x, y]: Point): Point => {
  const [u, v, w] = matrix.map((row) => dot(row, [x, y, 1])) as Three;
  return [u / w, v / w];
};

/** Where lines that are level on the page meet in the picture, which can be very far away. */
function meetingPoint(lines: Three[]): Three {
  const sum: Matrix = [
    [1e-9, 0, 0],
    [0, 1e-9, 0],
    [0, 0, 1e-9],
  ];
  for (const line of lines)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) sum[i]![j]! += line[i]! * line[j]!;
  const back = inverse(sum);
  let point: Three = [1, 1, 1];
  for (let i = 0; i < 30; i++) point = unit(back.map((row) => dot(row, point)) as Three);
  return point;
}

type Line = { quad: Quad; light: boolean; left: number; right: number };
/** Looks along a box for lines of writing, following its tilt. */
function writingIn(quad: Quad, { grey, width, height }: Picture): Line[] {
  const [tl, tr, br, bl] = cornersOf(quad) as [Point, Point, Point, Point];
  const tall = Math.round((bl[1] - tl[1] + br[1] - tr[1]) / 2);
  const wide = Math.round((tr[0] - tl[0] + br[0] - bl[0]) / 2);
  // The edge can still have some of the line in it.
  const rim = Math.max(3, Math.round(tall * 0.07));
  const [rows, columns] = [tall - rim * 2, wide - rim * 2];
  if (rows < 6 || columns < 4) return [];
  const flat = new Uint8Array(rows * columns);
  const shades = new Uint32Array(256);
  for (let v = 0, i = 0; v < rows; v++) {
    const [left, right] = [between(tl, bl, (v + rim) / tall), between(tr, br, (v + rim) / tall)];
    for (let u = 0; u < columns; u++, i++) {
      const t = (u + rim) / wide;
      const x = Math.min(width - 1, Math.max(0, Math.round(left[0] + (right[0] - left[0]) * t)));
      const y = Math.min(height - 1, Math.max(0, Math.round(left[1] + (right[1] - left[1]) * t)));
      flat[i] = grey[y * width + x]!;
      shades[flat[i]!]!++;
    }
  }
  /** How light the pixel is that has this many darker ones. */
  const shade = (darker: number) => {
    let sum = 0;
    for (let i = 0; i < 256; i++) if ((sum += shades[i]!) > darker) return i;
    return 255;
  };
  // White writing on a dark box stands out on the light side. A few odd pixels do not count.
  const few = Math.min(24, flat.length * 0.004);
  const paper = shade(flat.length / 2);
  const [darkest, lightest] = [paper - shade(few), shade(flat.length - 1 - few) - paper];
  const light = lightest > darkest * 1.2;
  const contrast = Math.max(darkest, lightest);
  if (contrast < 14) return [];
  const limit = paper + (light ? contrast : -contrast) * 0.45;
  const marked = (i: number) => (light ? flat[i]! >= limit : flat[i]! <= limit);
  // What is left of the table's own lines, at the very edge of the box.
  const trim = (size: number, across: number, at: (line: number, i: number) => number) => {
    const most = Math.max(3, Math.round(Math.min(rows, columns) * 0.12));
    for (const from of [0, size - 1]) {
      for (let n = 0; n < most; n++) {
        const line = Math.abs(from - n);
        let count = 0;
        for (let i = 0; i < across; i++) if (marked(at(line, i))) count++;
        if (count < across * 0.45) continue;
        for (let k = 0; k <= n; k++)
          for (let i = 0; i < across; i++) flat[at(Math.abs(from - k), i)] = paper;
      }
    }
  };
  trim(columns, rows, (u, v) => v * columns + u);
  trim(rows, columns, (v, u) => v * columns + u);

  const bands: { from: number; to: number; ink: number; left: number; right: number }[] = [];
  for (let v = 0; v < rows; v++) {
    let [count, first, last] = [0, columns, -1];
    for (let u = 0, i = v * columns; u < columns; u++, i++) {
      if (!marked(i)) continue;
      count++;
      if (u < first) first = u;
      last = u;
    }
    if (count === 0) continue;
    const before = bands.at(-1);
    const band =
      before && v - before.to <= 1 ? before : { from: v, to: v, ink: 0, left: columns, right: 0 };
    if (band !== before) bands.push(band);
    band.to = v + 1;
    band.ink += count;
    band.left = Math.min(band.left, first);
    band.right = Math.max(band.right, last + 1);
  }
  // Specks are not writing. A dash is, though it is not tall.
  const most = Math.max(0, ...bands.map(({ from, to }) => to - from));
  return bands
    .filter(({ from, to, ink }) => ink >= 8 && (to - from >= most * 0.45 || bands.length === 1))
    .map(({ from, to, left, right }) => {
      const room = Math.max(2, (to - from) * 0.15);
      const v0 = Math.max(0, from + rim - room) / tall;
      const v1 = Math.min(tall, to + rim + room) / tall;
      const u0 = Math.max(0, left + rim - room * 2) / wide;
      const u1 = Math.min(wide, right + rim + room * 2) / wide;
      const at = (u: number, v: number) => between(between(tl, bl, v), between(tr, br, v), u);
      const corners = [...at(u0, v0), ...at(u1, v0), ...at(u1, v1), ...at(u0, v1)] as Quad;
      return { quad: corners, light, left: (left + rim) / wide, right: (right + rim) / wide };
    });
}

/** Finds the boxes of a table in a picture, even a tilted one. Null if it has no lines. */
export function findGrid(picture: Picture): Grid | null {
  const small = halve(picture);
  let best: Lattice | null = null;
  // Most tables have dark lines. Coloured ones can have white lines or none, and some are very faint.
  const ways: Look[][] = [['dark'], ['light'], ['dark', 'edge']];
  for (const by of [9, 4, 2]) {
    const found = (turned: boolean) => {
      const of = (look: Look) => findStrokes(small, turned, look, look === 'edge' ? by + 2 : by);
      return { dark: of('dark'), light: of('light'), edge: of('edge') };
    };
    const [across, down] = [found(false), found(true)];
    for (const way of ways) {
      const lattice = latticeFrom(
        way.flatMap((look) => across[look]),
        way.flatMap((look) => down[look]),
      );
      if (lattice && (!best || lattice.score > best.score * 1.1)) best = lattice;
    }
  }
  return best && fill(picture, best);
}

type Lattice = { rows: Rule[]; columns: Rule[]; back: Matrix; cover: number; score: number };
/** Works out the whole table from the lines that can be seen. */
function latticeFrom(across: Stroke[], down: Stroke[]): Lattice | null {
  if (across.length < 2 || down.length < 2) return null;
  const flat = flatten(across, down);
  // The table is about 2 wide here, so this is a very small distance.
  let rows = rulesOf(across, flat, false, 0.012);
  let columns = rulesOf(down, flat, true, 0.012);
  // A line under a heading, or the edge of a picture, does not meet the others. A real line also
  // goes all the way from one to the next, and writing never does.
  for (let i = 0; i < 4; i++) {
    const keep = (rules: Rule[], others: Rule[]) =>
      rules.filter((rule) => {
        const meets = others.filter(
          (other) => seenBetween(other, rule.at - 0.02, rule.at + 0.02) > 0.2,
        );
        const whole = others.slice(1).filter((other, n) => {
          const before = others[n]!.at;
          const gap = other.at - before;
          return gap > 0.02 && seenBetween(rule, before + gap * 0.04, other.at - gap * 0.04) > 0.9;
        });
        return meets.length >= Math.max(2, others.length * 0.1) && whole.length >= 1;
      });
    [rows, columns] = [keep(rows, columns), keep(columns, rows)];
    if (rows.length < 3 || columns.length < 3) return null;
  }
  const [ends, sides] = [
    [columns[0]!.at, columns.at(-1)!.at],
    [rows[0]!.at, rows.at(-1)!.at],
  ] as [[number, number], [number, number]];
  const covered = [
    ...rows.map((rule) => Math.min(1, seenBetween(rule, ...ends))),
    ...columns.map((rule) => Math.min(1, seenBetween(rule, ...sides))),
  ];
  const cover = covered.reduce((sum, part) => sum + part, 0) / covered.length;
  const score = (rows.length - 1) * (columns.length - 1) * cover ** 3;
  return { rows, columns, back: inverse(flat), cover, score };
}

function fill(picture: Picture, { rows, columns, back }: Lattice): Grid {
  // Paper is never quite flat, so each corner is moved to where the lines really are.
  const near = (points: Point[], at: Point, i: 0 | 1) => {
    const other = i === 0 ? 1 : 0;
    const close = points.filter((point) => Math.abs(point[other] - at[other]) < 40);
    return close.length === 0 ? at[i] : middle(close.map((point) => point[i]));
  };
  const corners = rows.map((row) =>
    columns.map((column): Point => {
      const guess = move(back, [column.at, row.at]);
      const [x, y] = [near(column.points, guess, 0), near(row.points, guess, 1)];
      const sane = Math.hypot(x - guess[0], y - guess[1]) < 30;
      return sane ? [x, y] : guess;
    }),
  );
  const quadAt = (y: number, x0: number, x1: number): Quad => [
    ...corners[y]![x0]!,
    ...corners[y]![x1]!,
    ...corners[y + 1]![x1]!,
    ...corners[y + 1]![x0]!,
  ];
  const boxes: Box[] = [];
  for (let y = 0; y < rows.length - 1; y++) {
    for (let x = 0; x < columns.length - 1;) {
      let end = x + 1;
      // A heading can go across several columns. Its writing then crosses where the line would be.
      const open = (i: number) =>
        i < columns.length - 1 && seenBetween(columns[i]!, rows[y]!.at, rows[y + 1]!.at) < 0.2;
      while (open(end)) end++;
      let found = writingIn(quadAt(y, x, end), picture);
      if (end > x + 1) {
        const places = columns.slice(x + 1, end).map((_, i) => {
          const [from, to] = [corners[y]![x]![0], corners[y]![end]![0]];
          return (corners[y]![x + 1 + i]![0] - from) / (to - from);
        });
        const crosses = found.length > 0 && writingCrosses(found, places);
        if (!crosses) {
          end = x + 1;
          found = writingIn(quadAt(y, x, end), picture);
        }
      }
      boxes.push({ row: y, column: x, lines: found.map(({ quad, light }) => ({ quad, light })) });
      x = end;
    }
  }
  const top = Math.min(...corners[0]!.map((point) => point[1]));
  return { rows: rows.length - 1, columns: columns.length - 1, boxes, top: Math.max(0, top) };
}

/** True if there is one piece of writing in the middle, rather than one in each box. */
const writingCrosses = (found: Line[], places: number[]) => {
  const [left, right] = [
    Math.min(...found.map((line) => line.left)),
    Math.max(...found.map((line) => line.right)),
  ];
  const centred = Math.abs((left + right) / 2 - 0.5) < 0.1 || left < 0.08;
  return centred && places.length >= 2 && right - left < 0.5;
};
