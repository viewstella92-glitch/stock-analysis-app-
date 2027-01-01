// Next.js serves an expired cached response once more while it refreshes in the background. On an app opened a few
// times a day that means yesterday's price (or last week's chart) — enough to fire a false "support broken" alert.
// Putting the time slot in a header gives every slot its own cache entry, so an old one is never reused.
export function freshHeader(seconds) {
  return { 'x-cache-slot': String(Math.floor(Date.now() / (seconds * 1000))) };
}
