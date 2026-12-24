// Builds and checks levels.ts with the game's own puzzle code.
//   npm install typescript      (once)
//   node tools/levels.js        check the levels
//   node tools/levels.js build  make new ones
const fs = require("fs"), path = require("path"), ts = require("typescript")
const root = path.join(__dirname, "..")
Math.idiv = (a, b) => Math.trunc(a / b)
Array.prototype.insertAt = function (i, v) { this.splice(i, 0, v) }
const load = (f, out) => new Function(ts.transpile(fs.readFileSync(path.join(root, f), "utf8")) + `;return ${out}`)()
const { Board } = load("puzzle.ts", "{Board}")
const NODES = 1500          // for building; the game searches up to HINT_NODES
const HINT_NODES = 6000     // same as in main.ts

let seed = 7
const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n }
const pick = a => a[rnd(a.length)]

// w, h, empty cells, trees, bolted tracks, fewest and most slides, shortest route
const PLAN = [
    [4, 3, 6, 0, 0, 0, 0, 4], [4, 3, 6, 0, 0, 1, 1, 4], [4, 3, 5, 0, 0, 2, 3, 6],
    [4, 4, 7, 1, 0, 3, 4, 6], [4, 4, 6, 1, 0, 4, 5, 8], [5, 4, 8, 1, 1, 5, 6, 7],
    [5, 4, 7, 2, 1, 6, 7, 9], [5, 4, 6, 2, 1, 7, 8, 9], [5, 4, 5, 2, 1, 8, 9, 9],
    [5, 5, 8, 2, 2, 9, 10, 11], [5, 5, 7, 2, 2, 10, 11, 11], [5, 5, 6, 3, 2, 11, 12, 11],
    [6, 4, 5, 3, 2, 12, 13, 10], [5, 5, 5, 3, 2, 13, 14, 11], [6, 5, 8, 3, 2, 14, 15, 12],
    [6, 5, 7, 4, 3, 15, 17, 12], [6, 5, 6, 4, 3, 17, 19, 14], [6, 5, 5, 4, 3, 19, 21, 14],
    [6, 5, 4, 4, 3, 21, 24, 14], [6, 5, 3, 4, 3, 24, 32, 14],
]

function route(w, h, s, e, min) {
    for (;;) {
        let x = 0, y = s, r = "", used = new Set([s * w])
        for (;;) {
            if (x == w - 1 && y == e && r.length + 1 >= min) return r + "R"
            const o = [["U", 0, -1], ["R", 1, 0], ["D", 0, 1], ["L", -1, 0]].filter(([, a, b]) =>
                x + a >= 0 && x + a < w && y + b >= 0 && y + b < h && !used.has((y + b) * w + x + a))
            if (!o.length) break
            const [c, a, b] = pick(o)
            x += a; y += b; r += c; used.add(y * w + x)
        }
    }
}

function make([w, h, empty, trees, bolts, lo, hi, min]) {
    for (; ;) {
        const s = rnd(h), e = rnd(h), r = route(w, h, s, e, min)
        const b = new Board(Array(h).fill(".".repeat(w)), s, e, r)
        const free = [...Array(w * h).keys()].filter(c => !b.route.includes(c))
        if (free.length < empty + trees) continue
        const take = () => free.splice(rnd(free.length), 1)[0]
        for (let i = 0; i < trees; i++) b.kind[take()] = 1
        for (let i = 0; i < empty; i++) take()
        for (const c of free) b.kind[c] = 2 + rnd(2)
        b.route.forEach((c, i) => {
            b.kind[c] = b.routeKind[i]
            while (b.exitSide(c, "URDL".indexOf(i ? r[i - 1] : "R")) != "URDL".indexOf(r[i])) b.rotate(c)
        })
        for (let i = 0; i < bolts; i++) b.bolted[pick(b.route)] = true
        for (let i = 0; i < hi * 12; i++) {
            const c = rnd(w * h)
            if (b.canGrab(c)) b.slide(c, rnd(4))
        }
        for (let c = 0; c < w * h; c++) if (b.canGrab(c)) for (let i = rnd(4); i > 0; i--) b.rotate(c)
        const plan = b.solve(NODES, () => { })
        if (!plan || plan.length - 1 < lo || plan.length - 1 > hi) continue
        if (b.turnsNeeded(plan[plan.length - 1].layout, false) < 3) continue
        const ch = c => b.kind[c] < 2 ? ".#"[b.kind[c]]
            : (b.kind[c] == 2 ? (b.bolted[c] ? "=H" : "-|") : (b.bolted[c] ? "1234" : "Lr7J"))[b.rot[c]]
        const rows = []
        for (let y = 0; y < h; y++) rows.push([...Array(w).keys()].map(x => ch(y * w + x)).join(""))
        if (countStuck(() => new Board(rows, s, e, r), 40)) continue
        return { rows, s, e, r }
    }
}

// Follow Poppy's hints to the end. Returns how many it took, 0 if he got stumped.
function playHints(b) {
    let used = 0
    while (!b.isSolved()) {
        const h = b.hint(HINT_NODES, () => { })
        if (!h || ++used > 200) return 0
        if (h.from == h.to) { b.rotate(h.from); continue }
        // the hinted slide must be possible through empty cells
        const seen = new Set([h.from]), todo = [h.from]
        while (todo.length) {
            const c = todo.pop()
            for (let d = 0; d < 4; d++) {
                const m = b.neighbor(c, d)
                if (m >= 0 && !seen.has(m) && b.kind[m] == 0) { seen.add(m); todo.push(m) }
            }
        }
        if (!seen.has(h.to) || !b.canGrab(h.from)) throw new Error("impossible hint")
        b.kind[h.to] = b.kind[h.from]; b.rot[h.to] = b.rot[h.from]
        b.kind[h.from] = 0; b.rot[h.from] = 0
    }
    return used
}

// Scramble the level like a lost player would, then see if the hints still finish it.
function countStuck(make, tries) {
    let stuck = 0
    for (let t = 0; t < tries; t++) {
        const b = make()
        for (let i = 0; i < 300; i++) {
            const c = rnd(b.w * b.h)
            if (b.canGrab(c) && b.slide(c, rnd(4)) < 0) b.rotate(c)
        }
        if (!b.isSolved() && !playHints(b)) stuck++
    }
    return stuck
}

if (process.argv[2] == "build") {
    let out = "// GENERATED by tools/levels.js. Rows are described in puzzle.ts.\n// Each level: rows, start row, end row, the intended route.\nfunction loadLevel(n: number): Board {\n    switch (n) {\n"
    PLAN.forEach((p, i) => {
        const l = make(p)
        out += `        case ${i}: return new Board([\n${l.rows.map(r => `            "${r}"`).join(",\n")}\n        ], ${l.s}, ${l.e}, "${l.r}")\n`
    })
    out += `    }\n    return null\n}\n\nconst LEVEL_COUNT = ${PLAN.length}\n`
    fs.writeFileSync(path.join(root, "levels.ts"), out)
}

const { loadLevel, LEVEL_COUNT } = new Function("Board", ts.transpile(fs.readFileSync(path.join(root, "levels.ts"), "utf8")) + ";return {loadLevel,LEVEL_COUNT}")(Board)
let bad = 0
seed = 12345            // different messes from the ones used while building
for (let n = 0; n < LEVEL_COUNT; n++) {
    const make = () => loadLevel(n)
    const slides = make().solve(NODES, () => { }).length - 1
    const start = playHints(make())
    const stuck = countStuck(make, 40)
    if (make().isSolved() || !start || stuck) bad++
    console.log(`level ${n + 1}: ${slides} slides, ${start} hints to finish, stuck ${stuck}/40`)
}
console.log(bad ? "PROBLEMS in " + bad + " levels" : "all levels ok")
process.exit(bad ? 1 : 0)
