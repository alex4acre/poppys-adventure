// The puzzle rules and Poppy's hint solver. No drawing or input in here, so
// tools/levels.js can run the same code to build and check the levels.
//
// Sides of a cell: 0 up, 1 right, 2 down, 3 left.
// The train always comes in from the left at startRow and must leave on the
// right at endRow.

enum Kind {
    Empty = 0,
    Tree = 1,       // blocks the cell
    Straight = 2,   // rot 0 = left-right, 1 = up-down
    Curve = 3       // rot r joins side r and side r + 1
}

class Hint {
    from: number            // cell of the track to use
    to: number              // where to slide it; same as from = rotate it
    constructor(from: number, to: number) {
        this.from = from
        this.to = to
    }
}

// One position in the solver's search.
class SearchNode {
    layout: number[]
    parent: SearchNode
    from: number
    to: number
    steps: number
    constructor(layout: number[], parent: SearchNode, from: number, to: number, steps: number) {
        this.layout = layout
        this.parent = parent
        this.from = from
        this.to = to
        this.steps = steps
    }
}

class Board {
    w: number
    h: number
    startRow: number
    endRow: number
    kind: number[]
    rot: number[]
    bolted: boolean[]       // can't be moved or rotated
    route: number[]         // cells of the intended solution, in order
    routeKind: number[]     // what each route cell needs

    // The rest of a hint already worked out, so hints keep heading the same way.
    private plan: SearchNode[]

    // rows: '.' empty, '#' tree, '-' '|' straight, 'L' 'r' '7' 'J' curves;
    // bolted tracks are '=' 'H' and '1' '2' '3' '4' (= L r 7 J).
    // route: the solution as moves from the left edge, e.g. "RRDR".
    constructor(rows: string[], startRow: number, endRow: number, route: string) {
        this.h = rows.length
        this.w = rows[0].length
        this.startRow = startRow
        this.endRow = endRow
        this.kind = []
        this.rot = []
        this.bolted = []
        this.plan = []
        for (const row of rows) {
            for (let x = 0; x < this.w; x++) {
                const i = ".#-|=HLr7J1234".indexOf(row.charAt(x))
                this.bolted.push(i == 4 || i == 5 || i >= 10)
                if (i < 2) {
                    this.kind.push(i)
                    this.rot.push(0)
                } else if (i < 6) {
                    this.kind.push(Kind.Straight)
                    this.rot.push(i % 2)
                } else {
                    this.kind.push(Kind.Curve)
                    this.rot.push((i - 6) % 4)
                }
            }
        }
        this.route = []
        this.routeKind = []
        let cell = startRow * this.w
        for (let i = 0; i < route.length; i++) {
            const into = i == 0 ? "R" : route.charAt(i - 1)
            this.route.push(cell)
            this.routeKind.push(into == route.charAt(i) ? Kind.Straight : Kind.Curve)
            cell = this.neighbor(cell, "URDL".indexOf(route.charAt(i)))
        }
    }

    // The cell next to this one, or -1 past the edge.
    neighbor(cell: number, side: number): number {
        const x = cell % this.w
        if (side == 0) return cell >= this.w ? cell - this.w : -1
        if (side == 1) return x < this.w - 1 ? cell + 1 : -1
        if (side == 2) return cell < this.w * (this.h - 1) ? cell + this.w : -1
        return x > 0 ? cell - 1 : -1
    }

    isTrack(cell: number): boolean {
        return this.kind[cell] >= Kind.Straight
    }

    canGrab(cell: number): boolean {
        return this.isTrack(cell) && !this.bolted[cell]
    }

    rotate(cell: number) {
        this.rot[cell] = (this.rot[cell] + 1) % (this.kind[cell] == Kind.Straight ? 2 : 4)
    }

    // Slide a track one cell. Returns the new cell, or -1 if something is in the way.
    slide(cell: number, side: number): number {
        const to = this.neighbor(cell, side)
        if (to < 0 || this.kind[to] != Kind.Empty) return -1
        this.kind[to] = this.kind[cell]
        this.rot[to] = this.rot[cell]
        this.kind[cell] = Kind.Empty
        this.rot[cell] = 0
        return to
    }

    // The side a train leaves by when it is heading in direction dir, or -1.
    exitSide(cell: number, dir: number): number {
        const side = (dir + 2) % 4
        const r = this.rot[cell]
        if (this.kind[cell] == Kind.Straight) return dir % 2 != r ? dir : -1
        if (this.kind[cell] == Kind.Curve) {
            if (side == r) return (r + 1) % 4
            if (side == (r + 1) % 4) return r
        }
        return -1
    }

    // The cells a train could drive over right now, starting at the left edge.
    connected(): number[] {
        const cells: number[] = []
        let cell = this.startRow * this.w
        let dir = 1
        while (cell >= 0) {
            dir = this.exitSide(cell, dir)
            if (dir < 0) break
            cells.push(cell)
            cell = this.neighbor(cell, dir)
        }
        return cells
    }

    isEnd(cell: number, dir: number): boolean {
        return dir == 1 && cell == this.endRow * this.w + this.w - 1
    }

    isSolved(): boolean {
        let cell = this.startRow * this.w
        let dir = 1
        while (cell >= 0) {
            dir = this.exitSide(cell, dir)
            if (dir < 0) return false
            if (this.isEnd(cell, dir)) return true
            cell = this.neighbor(cell, dir)
        }
        return false
    }

    // ------------------------------------------------------------- the solver

    // Is there a finished line if tracks only rotate? Returns the fewest tracks
    // to rotate, or 99, and leaves the first of them in firstTurn.
    private firstTurn: number
    private best: number

    turnsNeeded(layout: number[], anyWillDo: boolean): number {
        this.best = 99
        this.firstTurn = -1
        this.follow(layout, this.startRow * this.w, 1, 0, 0, -1, anyWillDo)
        return this.best
    }

    private follow(layout: number[], cell: number, dir: number, used: number, turns: number, first: number, anyWillDo: boolean) {
        if (cell < 0 || (used & (1 << cell)) || turns >= this.best) return
        if (anyWillDo && this.best < 99) return
        const k = layout[cell]
        if (k < Kind.Straight) return
        const now = this.exitSide(cell, dir)
        used |= 1 << cell
        for (let out = 0; out < 4; out++) {
            if (out == (dir + 2) % 4) continue
            if ((out == dir) != (k == Kind.Straight)) continue
            const right = out == now
            if (this.bolted[cell] && !right) continue
            const t = right ? turns : turns + 1
            const f = right || first >= 0 ? first : cell
            if (this.isEnd(cell, out)) {
                if (t < this.best) {
                    this.best = t
                    this.firstTurn = f
                }
            } else {
                this.follow(layout, this.neighbor(cell, out), out, used, t, f, anyWillDo)
            }
        }
    }

    // Rough number of slides left to build the intended route.
    private distance(layout: number[]): number {
        let total = 0
        for (let i = 0; i < this.route.length; i++) {
            const cell = this.route[i]
            const need = this.routeKind[i]
            if (layout[cell] == need) continue
            let near = 12
            for (let c = 0; c < layout.length; c++) {
                if (layout[c] != need || this.bolted[c]) continue
                const at = this.route.indexOf(c)
                if (at >= 0 && this.routeKind[at] == need) continue
                const d = Math.abs(c % this.w - cell % this.w)
                    + Math.abs(Math.idiv(c, this.w) - Math.idiv(cell, this.w))
                if (d < near) near = d
            }
            total += near + (layout[cell] == Kind.Empty ? 0 : 1)
        }
        return total
    }

    // Slides that make the line possible, one cell at a time. null if it takes
    // more than maxNodes positions to find. rest() is called now and then so the
    // game keeps running during a long search.
    solve(maxNodes: number, rest: () => void): SearchNode[] {
        const seen: { [key: string]: boolean } = {}
        const buckets: SearchNode[][] = []
        const layout = this.kind.slice(0)
        const root = new SearchNode(layout, null, -1, -1, 0)
        if (this.turnsNeeded(layout, true) < 99) return [root]
        seen[layout.join("")] = true
        let low = this.distance(layout) * 3
        while (buckets.length <= low) buckets.push([])
        buckets[low].push(root)
        let count = 0
        while (low < buckets.length) {
            if (buckets[low].length == 0) {
                low++
                continue
            }
            const node = buckets[low].pop()
            count++
            if (count > maxNodes) return null
            if (count % 20 == 0) rest()
            for (let to = 0; to < layout.length; to++) {
                if (node.layout[to] != Kind.Empty) continue
                for (let side = 0; side < 4; side++) {
                    const from = this.neighbor(to, side)
                    if (from < 0 || node.layout[from] < Kind.Straight || this.bolted[from]) continue
                    const next = node.layout.slice(0)
                    next[to] = next[from]
                    next[from] = Kind.Empty
                    const key = next.join("")
                    if (seen[key]) continue
                    seen[key] = true
                    const child = new SearchNode(next, node, from, to, node.steps + 1)
                    if (this.turnsNeeded(next, true) < 99) {
                        const path: SearchNode[] = []
                        for (let n = child; n; n = n.parent) path.insertAt(0, n)
                        return path
                    }
                    const f = child.steps + this.distance(next) * 3
                    while (buckets.length <= f) buckets.push([])
                    buckets[f].push(child)
                    if (f < low) low = f
                }
            }
        }
        return null
    }

    // What to do next, or null if Poppy is stumped.
    hint(maxNodes: number, rest: () => void): Hint {
        if (this.turnsNeeded(this.kind, false) < 99) {
            return this.firstTurn < 0 ? null : new Hint(this.firstTurn, this.firstTurn)
        }
        let at = this.planIndex()
        if (at < 0) {
            this.plan = this.solve(maxNodes, rest) || []
            at = this.planIndex()
            if (at < 0) return null
        }
        // Slides of the same track in a row are one hint.
        const from = this.plan[at + 1].from
        let to = this.plan[at + 1].to
        for (let i = at + 2; i < this.plan.length && this.plan[i].from == to; i++) to = this.plan[i].to
        return new Hint(from, to)
    }

    private planIndex(): number {
        const key = this.kind.join("")
        for (let i = 0; i < this.plan.length - 1; i++) {
            if (this.plan[i].layout.join("") == key) return i
        }
        return -1
    }
}
