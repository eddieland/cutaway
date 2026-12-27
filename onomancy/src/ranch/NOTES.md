# Ranch notes

The state of the work. Read this first when you continue it.

## The parts

| Part | Holds |
| --- | --- |
| `src/stage` | Creatures, voices, and the ranch, from plain data. ADR 0016. |
| `src/sim`, `src/content`, `src/portal` | The creature has a say (ADR 0017), and calls from the corner (ADR 0018). |
| `src/ranch` | The client. `index.html` is its page, and `ranch.html` forwards to it. ADR 0021. |
| `docs/brief/` | `directions.md`, `ranch.md`, and `lead.md`, all proposals. |

## Status

- [x] Stage: creatures from a word, their feelings, their idle life, and 31 actions
- [x] Stage: the ranch, with weather, seasons, time of day, a crowd, and a supper bowl
- [x] Stage: voices, ambience, and music. No person has listened to them.
- [x] Rules: the creature has a say
- [x] Rules: calls from the corner
- [x] Client: a life, a farewell, a succession, and a family on the ranch
- [x] One file to open: `pnpm build:ranch`
- [x] Three critic rounds, on pictures, play logs, and the built file
- [x] A rancher who meets a new player, teaches by doing, and helps with the first goodbye
- [x] Pats, naps, small errands, a treat each month, and pictures in the book
- [ ] A person plays it
- [ ] A real phone runs it. The picture lowers its own resolution when frames run long, but nobody has measured that.

## Known limits

- A life takes well over an hour at normal speed. The button "Faster" and a tap on the text shorten it.
- The first meets, at rank E, are easy. Rank C is a wall for about a year and a half. The page now says so.
- There are three foods, so the search for a favorite is short.
- No harness policy calls from the corner. A separate simulation chose the value of `corner.edge`.
- Tastes, tempers, and the look of a word come from different sources. The hash does not know what a word means.
