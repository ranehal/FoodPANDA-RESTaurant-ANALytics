# Restaurant Radar: launch film spec

**Goal.** Show that most menu prices stand still, so a real drop is worth knowing.

**Idea.** Circles. The plate rolls in, becomes a pie chart, then a ring that measures the price. Every cut opens as a circle.

## Output

1920 × 1080, 30 fps, 20.2 s (606 frames), H.264 with AAC sound, no voiceover. Built as HTML with a paused GSAP timeline and rendered frame by frame with HyperFrames.

## Time

Music at 121.95 BPM: one beat is 0.492 s, or 14.8 frames. Cuts and landings are placed against that beat.

## Look

- Pink `#ff2b85`, black `#111`, white
- Dela Gothic One, Outfit 700
- Plates 840 to 1200 px wide

## Motion

- The first plate rolls 1300 px and turns 125°, so it does not skid
- Iris cuts take 0.62 s, `power2.in`, and start at the last thing that moved
- A ring unwinds to today's share of the highest price: 520 of 890 is 58%
- Titles stand still once they have landed; the end card holds

## Shots

| Time | Frames | What happens |
|---|---|---|
| 0 to 3.4 s | 0 to 101 | 45,816 dishes |
| 3.4 to 6.8 s | 102 to 203 | 81% never changed price in five months |
| 6.8 to 10.8 s | 204 to 323 | Fried nori prawn tacos, Izakaya: ৳890 to ৳520 |
| 10.8 to 13.7 s | 324 to 410 | Misu soup, same kitchen: ৳90 to ৳180. "Wait." |
| 13.7 to 15.7 s | 411 to 470 | 23 plates bounce in: only 23 real lows |
| 15.7 to 17.7 s | 471 to 530 | Real dashboard |
| 17.7 to 20.2 s | 531 to 605 | End card |

## Not allowed

No panda mascot animation, no delivery scooter, no squares. No dark void with a glow, no purple gradient, no invented numbers or reviews.

## Facts

- Every price, date and total comes from this repo's own recorded data. The dashboard on screen is the live page.
- A price counts as a low only if it has been at least 3% and ৳1 higher before.

## Sound

Music: Mixkit, free licence. Effects: Pixabay licence. The sounds sit on visible actions.
