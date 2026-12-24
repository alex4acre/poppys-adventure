# Poppy's Grand Adventure

A sliding-track puzzle for MakeCode Arcade. Poppy is getting his model trains
ready for a visit from his grandkids: slide and turn the track pieces until the
train can get from **A** to **B**.

## Play it

1. Open https://arcade.makecode.com
2. Choose **Import**, then **Import URL**, and paste this repository's GitHub URL.
3. The game opens in the JavaScript editor and runs in the simulator.

## How to play

| Control | Hands empty | Holding a track |
|---|---|---|
| D-pad | Choose a piece | Slide it into an empty space |
| A | Grab it | Turn it |
| B | Ask Poppy for a hint | Set it down |

- Rails turn **orange** as far as the train can go. Set down the last piece and
  the train sets off.
- **Trees** block a space. **Bolted** tracks (dark, with bolts) can't move or turn.
- There are 20 levels, and they get harder: bigger boards, more trees and bolts,
  fewer empty spaces. The grandkids arrive as you go and stay to cheer.
- Progress is saved. On the title screen, left and right choose a level you've reached.

## Project layout

| File | What it is |
|---|---|
| `main.ts` | The game: controls, Poppy, the grandkids, the train, all the screens and words |
| `puzzle.ts` | The puzzle rules and the solver behind Poppy's hints |
| `draw.ts` | Track tiles, the train and text helpers |
| `levels.ts` | Generated levels |
| `art.ts` | Generated characters. Don't edit by hand |
| `tools/levels.js` | Checks that Poppy's hints can finish every level (`node tools/levels.js`); add `build` to make new levels |
| `tools/build_art.py` | Poppy and the grandkids as text drawings; builds `art.ts` |

#### Metadata (used for search, rendering)

* for PXT/arcade
<script src="https://makecode.com/gh-pages-embed.js"></script><script>makeCodeRender("{{ site.makecode.home_url }}", "{{ site.github.owner_name }}/{{ site.github.repository_name }}");</script>
