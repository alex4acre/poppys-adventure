// Poppy's Grand Adventure
//
// Poppy is getting his model trains ready for a visit from his grandkids.
// Slide and turn the track pieces until the train can get from A to B.
// D-pad picks a piece, A grabs it. While you hold it the d-pad slides it into
// empty spaces, A turns it and B sets it down. With nothing in hand, B asks
// Poppy for a hint.
//
// puzzle.ts has the rules and the hint solver, levels.ts the levels, art.ts
// Poppy, and draw.ts the tiles and the train.

enum Mode { Title, Story, Play, Think, Train, Clear, End }

const HINT_NODES = 6000         // how hard Poppy thinks before giving up
const PANEL_X = 128             // the board is left of this, Poppy's corner right
const SAVE_KEY = "poppy-level"

const PRAISE = ["Great move!", "That's the way!", "Looking good!", "Nice work!", "Now we're rolling!"]
const STORY = [
    "Hi there, I'm Poppy! Welcome to my workshop.",
    "My GRAND kids are coming to visit, and they love my model trains!",
    "Help me get every train running from A to B for them!"
]

// The grandkids turn up one by one, then crowd in behind Poppy to watch.
class Kid {
    name: string
    level: number           // arrives before this level (0 = the first)
    art: Image
    x: number               // where the face shows around Poppy while playing
    y: number
    backLevel: number       // from this level a smaller kid stands in front...
    backY: number           // ...so this one moves up behind
    storyX: number          // the same, on the story screens
    storyY: number
    welcome: string
    hello: string
    cheers: string[]
    constructor(name: string, level: number, art: Image, x: number, y: number, backLevel: number, backY: number,
        storyX: number, storyY: number, welcome: string, hello: string, cheers: string[]) {
        this.name = name
        this.level = level
        this.art = art
        this.x = x
        this.y = y
        this.backLevel = backLevel
        this.backY = backY
        this.storyX = storyX
        this.storyY = storyY
        this.welcome = welcome
        this.hello = hello
        this.cheers = cheers
    }
}
// Back row first, so the smaller kids are drawn in front.
const KIDS = [
    new Kid("AJ", 3, Art.AJ, 128, 65, 11, 51, 58, 18,
        "Look who's here! It's my grandkid AJ!", "Hi Poppy! Can I watch the trains?",
        ["Go Poppy, go!", "That was awesome!", "You got this, Poppy!"]),
    new Kid("DAVID", 7, Art.DAVID, 144, 67, 15, 54, 126, 26,
        "Well hello, David! Pull up a stool.", "Wow, Poppy! That's a lot of track!",
        ["Nice one, Poppy!", "Faster, faster!", "Poppy's the best!"]),
    new Kid("MARY KATE", 11, Art.MARY_KATE, 127, 66, 99, 66, 38, 42,
        "Mary Kate! You're just in time.", "Choo choo! I want to see them go!",
        ["Yay, Poppy!", "You can do it!", "Choo choo!"]),
    new Kid("ELLIE", 15, Art.ELLIE, 144, 68, 99, 68, 128, 52,
        "And here's baby Ellie! Now everybody's here.", "Goo! Choo!",
        ["Goo goo!", "Choo! Choo!", "Ba ba!"])
]

const INTROS = [
    "Grab a track with A, A again turns it.",
    "Grab a track, then slide it into place.",
    "Orange rails show where I can drive.",
    "Trees stay put, so work around them.",
    "Stuck? Press B and I'll give a hint.",
    "See the bolts? That track won't budge."
]
const MORE_INTROS = ["Take your time with this one.", "Measure twice, slide once!", "Ooh, this is a good one.", "The grandkids will love this one!"]

let mode = Mode.Title
let level = 0
let page = 0                    // of the story
let arrivedAt = 0
let visitor: Kid = null         // who the story is about; null = the opening
let unlocked = Math.min(settings.readNumber(SAVE_KEY) || 0, LEVEL_COUNT - 1)
let board: Board = null
let boardX = 0
let boardY = 0
let cursor = 0
let holding = false
let grabbedFrom = 0             // where and how the held piece was picked up
let grabbedRot = 0
let reachBefore = 0
let moves = 0
let reach: number[] = []        // cells the train can reach, for the orange rails
let hint: Hint = null
let slideX = 0                  // the held piece glides the last few pixels
let slideY = 0
let lastPress = 0

// ------------------------------------------------------------------- Poppy

let speech: string[] = []
let speechStart = 0
let cheerUntil = 0
let speaker: Kid = null         // null = Poppy
let hopUntil = 0                // the kids jump up and down until then

function say(text: string) {
    // the story screens have a wider bubble
    speech = Draw.wrap(text, mode == Mode.Story || mode == Mode.End ? 25 : 20)
    speechStart = game.runtime()
    speaker = null
}

function kidSays(kid: Kid, text: string) {
    say(kid.name + ": " + text)
    speaker = kid
}

function cheer(text: string) {
    say(text)
    cheerUntil = game.runtime() + 1500
    hopUntil = cheerUntil
}

function kidsHere(): Kid[] {
    return KIDS.filter(kid => level >= kid.level)
}

// One of the kids cheers Poppy on, if any are here.
function kidCheer() {
    const kids = kidsHere()
    if (kids.length == 0) return
    const kid = kids[randint(0, kids.length - 1)]
    kidSays(kid, kid.cheers[randint(0, kid.cheers.length - 1)])
}

// How far off the ground a kid is right now.
function hop(kid: Kid): number {
    const t = game.runtime()
    const excited = t < hopUntil || mode == Mode.Train || mode == Mode.Clear || mode == Mode.End
    if (!excited && !(speaker == kid && t - speechStart < 1500)) return 0
    return Math.idiv(t + kid.level * 45, 140) % 2 * 2
}

function lettersShown(): number {
    return Math.idiv(game.runtime() - speechStart, 25)
}

function speechLength(): number {
    let n = 0
    for (const line of speech) n += line.length
    return n
}

function poppyFrame(): Image {
    const t = game.runtime()
    if ((t < cheerUntil && mode != Mode.Story) || mode == Mode.Clear || mode == Mode.End) {
        return Math.idiv(t, 200) % 2 ? Art.POPPY_CHEER : Art.POPPY_CHEER2
    }
    if (!speaker && lettersShown() < speechLength()) return Math.idiv(t, 120) % 2 ? Art.POPPY_TALK : Art.POPPY
    if (t % 3400 < 140) return Art.POPPY_BLINK
    return Math.idiv(t, 700) % 2 ? Art.POPPY : Art.POPPY_BOB
}

// ------------------------------------------------------------------- sounds

function beep(from: number, to: number, ms: number, volume: number) {
    music.play(music.createSoundEffect(WaveShape.Square, from, to, volume, 0, ms,
        SoundExpressionEffect.None, InterpolationCurve.Linear), music.PlaybackMode.InBackground)
}

function whistle() {
    control.runInParallel(() => {
        for (const ms of [180, 500]) {
            beep(740, 720, ms, 60)
            beep(932, 910, ms, 60)
            pause(ms + 60)
        }
    })
}

// ------------------------------------------------------------------- playing

function startLevel(n: number) {
    level = n
    board = loadLevel(n)
    boardX = Math.idiv(PANEL_X - board.w * Draw.TILE, 2)
    boardY = 12 + Math.idiv(80 - board.h * Draw.TILE, 2)
    cursor = board.startRow * board.w
    holding = false
    hint = null
    moves = 0
    reach = board.connected()
    engineAt = -1
    mode = Mode.Play
    lastPress = game.runtime()
    say(n < INTROS.length ? INTROS[n] : MORE_INTROS[n % MORE_INTROS.length])
}

// Start a level, unless a grandkid turns up first.
function goToLevel(n: number) {
    level = n
    page = 0
    for (const kid of KIDS) {
        if (kid.level == n) {
            mode = Mode.Story
            visitor = kid
            arrivedAt = game.runtime()
            hopUntil = game.runtime() + 2000
            say(kid.welcome)
            return
        }
    }
    startLevel(n)
}

function press(side: number) {
    lastPress = game.runtime()
    if (mode == Mode.Title) {
        if (side == 1 && level < unlocked) level++
        else if (side == 3 && level > 0) level--
        else return
        beep(400, 500, 40, 60)
        return
    }
    if (mode != Mode.Play) return
    if (!holding) {
        const next = board.neighbor(cursor, side)
        if (next >= 0) {
            cursor = next
            beep(300, 300, 20, 40)
        }
        return
    }
    const to = board.slide(cursor, side)
    if (to < 0) {
        beep(140, 100, 60, 60)
        return
    }
    cursor = to
    slideX = -Draw.DX[side] * Draw.TILE
    slideY = -Draw.DY[side] * Draw.TILE
    reach = board.connected()
    beep(200, 260, 50, 60)
}

function pressA() {
    lastPress = game.runtime()
    if (mode == Mode.Title) {
        whistle()
        if (level == 0) {
            mode = Mode.Story
            page = 0
            visitor = null
            say(STORY[0])
        } else {
            goToLevel(level)
        }
    } else if (mode == Mode.Story) {
        page++
        if (visitor && page == 1) kidSays(visitor, visitor.hello)
        else if (!visitor && page < STORY.length) say(STORY[page])
        else startLevel(level)
    } else if (mode == Mode.Clear) {
        if (level + 1 < LEVEL_COUNT) {
            goToLevel(level + 1)
        } else {
            mode = Mode.End
            say("Every train is running, and the whole family's here. Thank you!")
        }
    } else if (mode == Mode.End) {
        level = 0
        mode = Mode.Title
    } else if (mode == Mode.Play) {
        if (holding) {
            board.rotate(cursor)
            reach = board.connected()
            beep(500, 620, 40, 60)
        } else if (board.canGrab(cursor)) {
            holding = true
            grabbedFrom = cursor
            grabbedRot = board.rot[cursor]
            reachBefore = reach.length
            if (hint && hint.from != cursor) hint = null
            beep(350, 520, 60, 70)
        } else {
            beep(140, 100, 60, 60)
            if (board.isTrack(cursor)) say("That track is bolted down.")
            else if (board.kind[cursor] == Kind.Tree) say("That tree isn't going anywhere!")
            else say("That's empty. Slide a track there!")
        }
    }
}

function pressB() {
    lastPress = game.runtime()
    if (mode == Mode.Clear) {
        level = Math.min(level + 1, unlocked)
        mode = Mode.Title
        return
    }
    if (mode == Mode.Story) {
        startLevel(level)
        return
    }
    if (mode != Mode.Play) return
    if (holding) setDown()
    else askPoppy()
}

function setDown() {
    const hinted = !!hint
    holding = false
    hint = null
    beep(300, 180, 60, 70)
    if (cursor == grabbedFrom && board.rot[cursor] == grabbedRot) return
    moves++
    if (board.isSolved()) {
        cheer("All aboard!")
        runTrain()
    } else if (reach.length > reachBefore) {
        cheer(PRAISE[randint(0, PRAISE.length - 1)])
        // sometimes one of the kids shouts it instead
        if (randint(0, 2) == 0) kidCheer()
    } else if (hinted) {
        say("Just like that!")
    } else if (moves % 4 == 0) {
        kidCheer()
    }
}

function askPoppy() {
    mode = Mode.Think
    say("Hmm, let me see...")
    hint = board.hint(HINT_NODES, () => pause(1))
    mode = Mode.Play
    lastPress = game.runtime()
    if (!hint) say("Tricky! Move a few tracks and ask me.")
    else if (hint.from == hint.to) say("Try turning the flashing track.")
    else say("Slide the flashing track to the star.")
}

// ------------------------------------------------------------------- the train

// Every pixel of the trip, so the engine and cars can follow each other.
let pathX: number[] = []
let pathY: number[] = []
let pathTurn: number[] = []
let engineAt = -1

function addPoint(x: number, y: number, heading: number) {
    pathX.push(x)
    pathY.push(y)
    pathTurn.push(heading)
}

function buildPath() {
    pathX = []
    pathY = []
    pathTurn = []
    const half = Draw.TILE / 2
    const startY = boardY + board.startRow * Draw.TILE + half
    for (let x = boardX - 48; x < boardX; x++) addPoint(x, startY, 0)
    let dir = 1
    for (const cell of reach) {
        const out = board.exitSide(cell, dir)
        const x = boardX + (cell % board.w) * Draw.TILE + half
        const y = boardY + Math.idiv(cell, board.w) * Draw.TILE + half
        const inX = x - Draw.DX[dir] * half
        const inY = y - Draw.DY[dir] * half
        if (out == dir) {
            for (let i = 0; i < 16; i++) addPoint(inX + Draw.DX[dir] * i, inY + Draw.DY[dir] * i, (dir - 1) * 4)
        } else {
            // a quarter circle around the corner between the two sides
            for (let i = 0; i < 13; i++) {
                const a = i / 13 * Math.PI / 2
                const ahead = Math.sin(a) * half
                const across = (1 - Math.cos(a)) * half
                const turn = Math.round(i / 13 * 4) * ((out - dir + 4) % 4 == 1 ? 1 : -1)
                addPoint(inX + Draw.DX[dir] * ahead + Draw.DX[out] * across,
                    inY + Draw.DY[dir] * ahead + Draw.DY[out] * across, (dir - 1) * 4 + turn)
            }
        }
        dir = out
    }
    const endX = boardX + board.w * Draw.TILE
    const endY = boardY + board.endRow * Draw.TILE + half
    for (let x = endX; x <= endX + half; x++) addPoint(x, endY, 0)
}

function runTrain() {
    mode = Mode.Train
    buildPath()
    engineAt = 40
    whistle()
}

function trainArrived() {
    engineAt = pathX.length - 1
    mode = Mode.Clear
    if (level + 1 < LEVEL_COUNT && level + 1 > unlocked) {
        unlocked = level + 1
        settings.writeNumber(SAVE_KEY, unlocked)
    }
    music.play(music.melodyPlayable(music.powerUp), music.PlaybackMode.InBackground)
    say(moves == 1 ? "Right on time! Just 1 move." : "Right on time! That took " + moves + " moves.")
}

// ------------------------------------------------------------------- drawing

function cellX(cell: number): number {
    return boardX + (cell % board.w) * Draw.TILE
}

function cellY(cell: number): number {
    return boardY + Math.idiv(cell, board.w) * Draw.TILE
}

// Corner brackets around a cell.
function brackets(target: Image, x: number, y: number, color: number) {
    for (const p of [0, 1]) {
        const s = 17 - p * 2
        const c = p ? color : 15
        const l = 4 - p
        for (const dx of [0, s]) {
            for (const dy of [0, s]) {
                target.fillRect(x - 1 + p + (dx ? dx - l + 1 : 0), y - 1 + p + dy, l, 1, c)
                target.fillRect(x - 1 + p + dx, y - 1 + p + (dy ? dy - l + 1 : 0), 1, l, c)
            }
        }
    }
}

const STAR = img`
    . . . . f f . . . .
    . . . f 5 5 f . . .
    f f f f 5 5 f f f f
    f 5 5 5 5 5 5 5 5 f
    . f 5 5 5 5 5 5 f .
    . . f 5 5 5 5 f . .
    . f 5 5 5 5 5 5 f .
    . f 5 5 f f 5 5 f .
    f 5 f f . . f f 5 f
    f f . . . . . . f f
`

function drawTrain(target: Image) {
    for (let car = 2; car >= 0; car--) {
        const at = Math.floor(engineAt) - car * 14
        if (at < 0) continue
        const img = Draw.train(car == 0, pathTurn[at])
        target.drawTransparentImage(img, Math.round(pathX[at]) - 10, Math.round(pathY[at]) - 10)
    }
    if (mode == Mode.Train) {
        // puffs of steam left behind the engine
        for (let i = 1; i < 4; i++) {
            const at = Math.floor(engineAt) - (Math.floor(engineAt) % 9) - i * 9 + 12
            if (at < 0 || at >= pathX.length || at > engineAt) continue
            target.fillCircle(Math.round(pathX[at]), Math.round(pathY[at]) - 4 - i * 3, 4 - i, i == 1 ? 1 : 11)
        }
    }
}

function drawBoard(target: Image) {
    const w = board.w * Draw.TILE
    const h = board.h * Draw.TILE
    const flash = Math.idiv(game.runtime(), 250) % 2 == 0

    // lines in from A and out to B
    const startY = boardY + board.startRow * Draw.TILE
    const endY = boardY + board.endRow * Draw.TILE
    for (let x = boardX - 16; x > -16; x -= 16) {
        target.drawTransparentImage(Draw.track(Kind.Straight, 0, false, 2), x, startY)
    }
    for (let x = boardX + w; x < PANEL_X; x += 16) {
        target.drawTransparentImage(Draw.track(Kind.Straight, 0, false, 2), x, endY)
    }

    target.fillRect(boardX - 1, boardY - 1, w + 2, h + 2, 15)
    target.fillRect(boardX, boardY, w, h, 6)
    for (let cell = 0; cell < board.kind.length; cell++) {
        const x = cellX(cell)
        const y = cellY(cell)
        if ((cell % board.w + Math.idiv(cell, board.w)) % 2) target.fillRect(x, y, 16, 16, 7)
        if (board.kind[cell] == Kind.Tree) target.drawTransparentImage(Draw.TREE, x, y)
        else if (board.isTrack(cell) && !(holding && cell == cursor)) {
            target.drawTransparentImage(Draw.track(board.kind[cell], board.rot[cell], board.bolted[cell],
                reach.indexOf(cell) >= 0 ? 1 : 0), x, y)
        }
    }

    // station signs
    sign(target, "A", boardX - 13, startY)
    sign(target, "B", boardX + w + 4, endY)

    if (engineAt >= 0) drawTrain(target)
    else target.drawTransparentImage(Draw.train(true, 0), boardX - 18, startY - 2)

    if (mode != Mode.Play && mode != Mode.Think) return
    if (hint && !holding && flash) brackets(target, cellX(hint.from), cellY(hint.from), 5)
    if (hint && hint.to != hint.from && flash && cursor != hint.to) {
        target.drawTransparentImage(STAR, cellX(hint.to) + 3, cellY(hint.to) + 3)
    }
    const x = cellX(cursor)
    const y = cellY(cursor)
    if (holding) {
        // lifted off the table, with a shadow
        const hx = x + slideX
        const hy = y + slideY
        target.fillRect(hx + 1, hy + 2, 16, 16, 15)
        target.drawTransparentImage(Draw.track(board.kind[cursor], board.rot[cursor], false,
            reach.indexOf(cursor) >= 0 ? 1 : 0), hx - 1, hy - 2)
        brackets(target, hx - 1, hy - 2, 4)
    } else {
        brackets(target, x, y, 1)
    }
}

function sign(target: Image, letter: string, x: number, railY: number) {
    const y = railY > boardY ? railY - 10 : railY + 17
    target.fillRect(x, y, 9, 9, 15)
    target.fillRect(x + 1, y + 1, 7, 7, 5)
    target.print(letter, x + 2, y + 2, 15, image.font5)
}

function drawSpeech(target: Image) {
    target.fillRect(2, 97, 125, 22, 15)
    target.fillRect(3, 98, 123, 20, 1)
    // the tail points at Poppy, or up at the kids
    for (let i = 0; i < 5 && speaker; i++) {
        target.fillRect(119 + i, 97 - i, 7 - i, 1, 1)
        target.setPixel(118 + i, 97 - i, 15)
        target.setPixel(126, 97 - i, 15)
    }
    for (let i = 0; i < 5 && !speaker; i++) {
        target.fillRect(126, 103 + i, 5 - i, 1, 1)
        target.setPixel(131 - i, 103 + i, 15)
    }
    if (!speaker) target.fillRect(126, 102, 6, 1, 15)
    let left = lettersShown()
    const top = speech.length > 1 ? 99 : 104
    for (let i = 0; i < speech.length && left > 0; i++) {
        target.print(speech[i].substr(0, left), 5, top + i * 9, 15, image.font8)
        left -= speech[i].length
    }
}

function drawGame(target: Image) {
    target.fill(9)
    // workbench under the board
    target.fillRect(0, 10, PANEL_X, 84, 14)
    for (let y = 22; y < 94; y += 12) target.fillRect(0, y, PANEL_X, 1, 12)
    drawBoard(target)

    target.fillRect(0, 0, 160, 10, 12)
    target.print("LEVEL " + (level + 1), 3, 1, 1, image.font8)
    const count = "MOVES " + moves
    target.print(count, 125 - count.length * 6, 1, 1, image.font8)

    target.fillRect(PANEL_X, 10, 32, 24, 12)
    if (mode == Mode.Clear) {
        Draw.button(target, 127, 12, "A", "NEXT")
        Draw.button(target, 127, 23, "B", "MENU")
    } else if (mode != Mode.Train) {
        Draw.button(target, 127, 12, "A", holding ? "TURN" : "GRAB")
        Draw.button(target, 127, 23, "B", holding ? "DROP" : "HINT")
    }
    target.fillRect(0, 94, PANEL_X, 26, 9)
    target.fillRect(PANEL_X, 34, 32, 86, 9)
    for (const kid of kidsHere()) {
        target.drawTransparentImage(kid.art, kid.x, (level >= kid.backLevel ? kid.backY : kid.y) - hop(kid))
    }
    target.drawTransparentImage(poppyFrame(), 128, 76)
    drawSpeech(target)
}

const BIG = image.scaledFont(image.font8, 2)

function drawDouble(target: Image, img: Image, left: number, top: number) {
    for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
            const c = img.getPixel(x, y)
            if (c) target.fillRect(left + x * 2, top + y * 2, 2, 2, c)
        }
    }
}

// A train that keeps circling past.
function passingTrain(target: Image, y: number) {
    for (let x = 0; x < 160; x += 16) target.drawTransparentImage(Draw.track(Kind.Straight, 0, false, 2), x, y + 2)
    const at = Math.idiv(game.runtime(), 30) % 260 - 20
    for (let car = 0; car < 3; car++) target.drawTransparentImage(Draw.train(car == 0, 0), at - car * 14, y)
}

function drawTitle(target: Image) {
    target.fill(9)
    // hills
    target.fillCircle(20, 100, 30, 7)
    target.fillCircle(64, 108, 32, 6)
    target.fillRect(0, 90, 160, 30, 7)
    passingTrain(target, 86)
    drawDouble(target, poppyFrame(), 104, 18)
    const words = ["POPPY'S", "GRAND", "ADVENTURE"]
    for (let i = 0; i < 3; i++) {
        const y = 6 + i * 19
        for (const dx of [-1, 1]) for (const dy of [-1, 1, 2]) target.print(words[i], 5 + dx, y + dy, 15, BIG)
        target.print(words[i], 5, y, i == 1 ? 5 : i == 0 ? 1 : 4, BIG)
    }

    target.fillRect(0, 106, 160, 14, 12)
    Draw.button(target, 4, 108, "A", "START")
    const text = (level > 0 ? "< " : "  ") + "LEVEL " + (level + 1) + (level < unlocked ? " >" : "  ")
    target.print(text, 156 - text.length * 6, 109, 1, image.font8)
}

// Poppy in his workshop: the opening, and the visit at the end.
function drawStory(target: Image) {
    target.fill(9)
    // shelf with trains waiting to be fixed up
    target.fillRect(0, 42, 160, 3, 14)
    target.fillRect(0, 45, 160, 1, 15)
    for (let i = 0; i < 7; i++) {
        if (i < 2 || i > 4) target.drawTransparentImage(Draw.train(i % 5 == 0, 0), 2 + i * 23, 28)
    }
    // the family behind the bench, faces around Poppy
    const arriving = mode == Mode.Story ? visitor : null
    for (const kid of kidsHere()) {
        if (kid != arriving) drawDouble(target, kid.art, kid.storyX, kid.storyY - hop(kid))
    }
    drawDouble(target, poppyFrame(), mode == Mode.Story && !visitor ? 48 : 76, 4)
    // workbench
    target.fillRect(0, 76, 160, 44, 14)
    target.fillRect(0, 76, 160, 1, 15)
    if (mode == Mode.End) passingTrain(target, 72)

    // whoever just got here walks in, in front of the bench
    if (arriving) {
        const x = Math.min(2, Math.idiv(game.runtime() - arrivedAt, 25) - 34)
        drawDouble(target, arriving.art, x, 90 - arriving.art.height * 2 - hop(arriving))
    }

    target.fillRect(2, 91, 156, 28, 15)
    target.fillRect(3, 92, 154, 26, 1)
    let left = lettersShown()
    for (let i = 0; i < speech.length && left > 0; i++) {
        target.print(speech[i].substr(0, left), 5, 92 + i * 9, 15, image.font8)
        left -= speech[i].length
    }
    target.fillRect(0, 0, 38, mode == Mode.Story ? 23 : 12, 12)
    Draw.button(target, 2, 2, "A", mode == Mode.Story ? "NEXT" : "MENU")
    if (mode == Mode.Story) Draw.button(target, 2, 13, "B", "SKIP")
}

// ------------------------------------------------------------------- setup

image.setPalette(Art.PALETTE)
level = unlocked
scene.createRenderable(1, target => {
    if (mode == Mode.Title) drawTitle(target)
    else if (mode == Mode.Story || mode == Mode.End) drawStory(target)
    else drawGame(target)
})

const PAD = [controller.up, controller.right, controller.down, controller.left]
PAD.forEach((button, side) => {
    button.onEvent(ControllerButtonEvent.Pressed, () => press(side))
    button.onEvent(ControllerButtonEvent.Repeated, () => press(side))
})
controller.A.onEvent(ControllerButtonEvent.Pressed, pressA)
controller.B.onEvent(ControllerButtonEvent.Pressed, pressB)

game.onUpdate(() => {
    if (slideX) slideX -= Math.sign(slideX) * 4
    if (slideY) slideY -= Math.sign(slideY) * 4
    if (mode == Mode.Train) {
        const half = pathX.length / 2
        if (engineAt < half && engineAt + 1.5 >= half) kidCheer()
        engineAt += 1.5
        if (engineAt >= pathX.length - 1) trainArrived()
    }
    if (mode == Mode.Play && !holding && game.runtime() - lastPress > 25000) {
        lastPress = game.runtime()
        say("Need a hand? Press B for a hint.")
    }
})
