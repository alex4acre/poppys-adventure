// Pictures made by code: track tiles, the train and text helpers.
namespace Draw {
    export const TILE = 16
    export const DX = [0, 1, 0, -1]
    export const DY = [-1, 0, 1, 0]

    const tiles: Image[] = []

    // A track piece. style: 0 normal, 1 the train can reach it, 2 no base (for
    // the stations). Bolted pieces get a dark base with bolts.
    export function track(kind: Kind, rot: number, bolted: boolean, style: number): Image {
        const id = (kind == Kind.Curve ? 4 + rot : rot) + (bolted ? 8 : 0) + style * 16
        if (!tiles[id]) tiles[id] = makeTrack(kind, rot, bolted, style)
        return tiles[id]
    }

    function makeTrack(kind: Kind, rot: number, bolted: boolean, style: number): Image {
        const img = image.create(TILE, TILE)
        if (style != 2) {
            img.fillRect(1, 0, 14, 16, 15)
            img.fillRect(0, 1, 16, 14, 15)
            img.fillRect(1, 1, 14, 14, bolted ? 12 : 11)
            img.fillRect(1, 1, 14, 1, bolted ? 11 : 1)
        }
        const rail = style == 1 ? 4 : bolted ? 11 : 15
        for (let y = 0; y < TILE; y++) {
            for (let x = 0; x < TILE; x++) {
                let across = 0          // distance from the middle of the line
                let tie = false
                if (kind == Kind.Straight) {
                    across = Math.abs((rot == 0 ? y : x) - 7.5)
                    tie = ((rot == 0 ? x : y) + 3) % 4 < 2
                } else {
                    // a quarter circle around one corner
                    const cx = rot < 2 ? 15.5 - x : x + 0.5
                    const cy = rot == 0 || rot == 3 ? y + 0.5 : 15.5 - y
                    const far = Math.sqrt(cx * cx + cy * cy)
                    const angle = Math.atan2(cy, cx)
                    across = Math.abs(far - 8)
                    for (const at of [0.2, 0.785, 1.37]) {
                        if (Math.abs(angle - at) * far < 1.1) tie = true
                    }
                }
                if (across >= 2 && across < 4) img.setPixel(x, y, rail)
                else if (across < 5.6 && tie) img.setPixel(x, y, 14)
            }
        }
        if (bolted) {
            for (const x of [2, 12]) {
                for (const y of [2, 12]) {
                    img.fillRect(x, y, 2, 2, 15)
                    img.setPixel(x, y, 1)
                }
            }
        }
        return img
    }

    export const TREE = img`
        . . . . . . f f f f . . . . . .
        . . . . f f 6 6 6 6 f f . . . .
        . . . f 6 6 7 6 6 6 6 6 f . . .
        . . f 6 7 7 7 6 6 6 7 6 6 f . .
        . f 6 6 7 7 6 6 6 7 7 6 6 6 f .
        . f 6 6 6 6 6 6 6 6 6 6 6 6 f .
        . f 6 7 7 6 6 6 7 7 6 6 6 6 f .
        . f 6 7 6 6 6 7 7 7 6 6 7 6 f .
        . f 6 6 6 6 6 6 6 6 6 7 7 6 f .
        . . f 6 6 7 6 6 6 6 6 6 6 f . .
        . . . f f 6 6 6 6 6 6 f f . . .
        . . . . . f f e e f f . . . . .
        . . . . . . f e e f . . . . . .
        . . . . . . f e e f . . . . . .
        . . . . . f e e e e f . . . . .
        . . . . . f f f f f f . . . . .
    `

    // Seen from above, heading right.
    const ENGINE = img`
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
        f f f f f f f f f f f f f . . .
        f 2 2 2 2 f c c c c c c f f . .
        f 2 3 3 2 f c b b b b c f 2 f .
        f 2 3 2 2 f c c c c f f c f 5 f
        f 2 2 2 2 f 5 c c f b b f f 5 f
        f 2 2 2 2 f 5 c c f b b f f 5 f
        f 2 2 2 2 f c c c c f f c f 5 f
        f 2 2 2 2 f c c c c c c f 2 f .
        f 2 2 2 2 f c c c c c c f f . .
        f f f f f f f f f f f f f . . .
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
    `
    const CAR = img`
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
        . . f f f f f f f f f f f f . .
        . . f 4 4 4 4 4 4 4 4 4 4 f . .
        . . f 4 f f f f f f f f 4 f . .
        . . f 4 f e e f e e e f 4 f . .
        f f f 4 f e d e e d e f 4 f f f
        f f f 4 f e e e e e e f 4 f f f
        . . f 4 f e e d e f e f 4 f . .
        . . f 4 f f f f f f f f 4 f . .
        . . f 4 4 4 4 4 4 4 4 4 4 f . .
        . . f f f f f f f f f f f f . .
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . .
    `
    const turned: Image[] = []

    // The engine or a car, turned to one of 16 headings (0 right, 4 down...).
    export function train(engine: boolean, heading: number): Image {
        heading = (heading + 32) % 16
        const id = heading + (engine ? 0 : 16)
        if (!turned[id]) {
            const src = engine ? ENGINE : CAR
            const out = image.create(20, 20)
            const c = Math.cos(heading * Math.PI / 8)
            const s = Math.sin(heading * Math.PI / 8)
            for (let y = 0; y < 20; y++) {
                for (let x = 0; x < 20; x++) {
                    const u = Math.floor((x - 9.5) * c + (y - 9.5) * s + 8)
                    const v = Math.floor((y - 9.5) * c - (x - 9.5) * s + 8)
                    if (u >= 0 && v >= 0 && u < 16 && v < 16) out.setPixel(x, y, src.getPixel(u, v))
                }
            }
            turned[id] = out
        }
        return turned[id]
    }

    // Round button with its letter, then what it does.
    export function button(target: Image, x: number, y: number, letter: string, label: string) {
        target.fillCircle(x + 4, y + 4, 4, letter == "A" ? 2 : 8)
        target.print(letter, x + 2, y + 2, 1, image.font5)
        target.print(label, x + 9, y + 2, 1, image.font5)
    }

    export function centered(target: Image, text: string, x: number, y: number, color: number, font: image.Font) {
        target.print(text, x - Math.idiv(text.length * font.charWidth, 2), y, color, font)
    }

    // Break text into lines of at most `width` letters. "\n" starts a new line.
    export function wrap(text: string, width: number): string[] {
        const lines: string[] = []
        for (const part of text.split("\n")) {
            let line = ""
            for (const word of part.split(" ")) {
                if (line && line.length + 1 + word.length > width) {
                    lines.push(line)
                    line = word
                } else {
                    line = line ? line + " " + word : word
                }
            }
            lines.push(line)
        }
        return lines
    }
}
