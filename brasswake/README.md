# Brasswake

Brasswake is a browser game in progress. Walk out of Bellwick through the north gate, call the town to the square, or
take the ferry in from the first island. On the island you’re the courier. The boat left without your mail. You can make
a new signal pole or win the brass to pay for one. Who gets a seat on the way home is up to you.

![Looking past the market crowd to Bellwick’s north gate and the snowy mountains](docs/bellwick.jpg)

## Play locally

Use Node.js 26, npm and a browser with WebGL 2. From the repository root run

```sh
npm ci
npm run dev
```

Open the local address Vite prints. Tap or click to walk, drag to look around and pinch or scroll to zoom. The first
gesture enables sound. Localhost or HTTPS lets the browser run the audio worklet.

| Path        | What to try                                                                              |
| ----------- | ---------------------------------------------------------------------------------------- |
| `/`         | Fly into Bellwick. Tap to land early or start in the square with `/?skip`.               |
| `/?boss=rutsow` | Start beside [Rutsow on the east road](docs/RUTSOW.md). This visit has its own save. |
| `/?boss=well` | Start beside [The Uphill Well](docs/UPHILL-WELL.md) in Ochre Reach. This visit has its own save. |
| `/?lodge`   | Meet [Mira by the lit lamp](docs/LODGE.md) at dusk. This visit has a separate local save. |
| `/island`   | Choose **Fix wheel**. Try a trade, fight for a seat or bring the boat back on your own.  |
| `/workshop` | Open the yard, skills, bag, menu studies and parts, figures, sound or shared-play trial. |

## What’s being tried

A fight advances one **tick** every 600 ms. You can leave your weapon to swing on its own or spend a bell to answer an
incoming blow. The road tests a different choice. With twelve places in your bag, what do you leave behind to bring home
a scale?

These are separate experiments. Entering town after the crossing starts a fresh visit. Shared play simulates two
connections locally. Lasting characters, the price of an evening’s supplies and the case for a shared world are open.
The [design notes](docs/README.md) explain what each experiment settled and where it fell short.

## Check a change

`npm run check` runs strict TypeScript, the Node tests and a production build. Run `npm test` or `npm run build`
separately, or `npm run preview` to serve the built pages. The build writes to `dist/`.

[MIT license](LICENSE). The [lettering and menu drawings](docs/MENUS.md) are also available under CC0.
