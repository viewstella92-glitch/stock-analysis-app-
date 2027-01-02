# Buy at support, add once, sell at resistance
108 large US stocks still listed today (so results are flattering), 2013-2025, one entry every 15 trading days, max 1 year, no stop.
`app.mjs` is the exact rule in `lib/swing.js`.

| Selling price above entry | Reached in a year | Median trading days | First fell 15%+ | Mean gain |
|---|---|---|---|---|
| 6-8% | 89% | 28 | 20% | 4.5% |
| 8-12% | 84% | 35 | 26% | 5.6% |
| 12-20% | 79% (74% near support) | 47 | 33% | 8.3% |
| 20-35% | 73% (63% near support, n 51) | 56 | 45% | 11.8% |

- Being at a support did not raise the odds; the distance to the resistance did.
- When the price fell to the add level (n 5,462): one buy 72% profitable, mean +0.6%; with one equal add 75%, +4.7%. More money is at risk when it fails.
- Holding a full year earned more on average than selling at the resistance.
- Entries overlap, so they are not independent.
