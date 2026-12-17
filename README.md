# Rookwise

A static chess website with local Stockfish 19 and Stockfish 19 Lite analysis, MultiPV board arrows, game review, Chess.com archive search, PGN import and an opening explorer.

## Run locally

From the repository root, run `python3 -m http.server 3000 --directory dist` and open http://localhost:3000/#analysis in a modern browser. No build step is needed.

## Hosting

Serve the contents of `dist/` over HTTPS with JavaScript modules and WebAssembly MIME types enabled. Keep the full engine files together in `dist/assets/`. The full engine loads about 80 MB on demand. The original Sites hosting configuration lives in `.openai/`.

Game imports and preferences are stored in the browser. Chess.com lookups and the optional Lichess Masters explorer use public APIs.

## Credits

[Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) is distributed under GPLv3. See `dist/assets/` for its license and notices for chess.js, Lucide and Inter. Opening names come from Lichess chess-openings and local statistics from PGN Mentor game collections.
