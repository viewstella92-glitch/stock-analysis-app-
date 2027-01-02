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

## Big levels and holding (current rule in `lib/swing.js`)
Good businesses only; survivors only, so flattering. `big.mjs`, `hold6.mjs`, rules fixed in `EXIT_RULES.md`.
- +30% was reached within 1 year in 44% of entries, within 3 years in 87% (37 stocks). 27% first fell 20%+. Big supports and resistances did not beat a flat +30%.
- Selling at a fair value from past P/E did not help (`exit.mjs`), so it is not used.
- Held 6 months to 6 years (28 stocks, entries 2013-2020): sell when the business is weak and the chart is tired, or weak two years in a row: 85% made 10%+, median +92%, worst tenth about 0%. Entries from 2017: 79%, worst tenth -21%.
- In the app "weak" = sales down two quarters in a row year on year, or margin 3+ points thinner than a year ago; two full years of falling sales also counts. That is close to the tested yearly rule, not identical.

## One yardstick per type of business (`goingOn` in `lib/swing.js`)
Tested (`hold7.mjs`): not counting a thinner margin as weakness while sales grow 15%+ gave the same result as counting it (median +99% vs +92%, 85% made 10%+ in both). After such a year the median gain was 17% a year, 11% after other weaknesses, but that is only 8 stocks.
Not tested, judgement only: the rules for cyclical, loss-making and financial companies.

## Logic audit, 2 Jan 2027 (`audit.mjs`: live rules replayed over 5 years, 108 stocks)
- Stage changes per stock per year 15.9 -> 10.1; repeated buy signals within 20 trading days 43% -> 12%; "tired" flips 3.1 -> 1.9 a year.
- Buying while the chart was tired or not made no real difference after a year (65% vs 66% profitable).
- `lib/release.js` read the newest quarter correctly for 13 of 18 companies, none wrong; the other 5 are left to SEC's data files.

## Automatic reading of releases (`lib/outlook.js`), 2 Jan 2027
Tried on the 14 watchlist stocks and 6 unseen ones (COST, CAT, MSFT, NKE, TSM, SHOP): usable for 18 of 20. NBIS and SHOP gave no usable sentence and say so. Full-year target changes checked by hand: LULU cut, INTU cut, LEU raised, NFLX kept. Not measured: whether target changes predict the price.
