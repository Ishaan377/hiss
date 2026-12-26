<p align="center"><img src="public/share.png" width="720" alt="Put your phone in the fridge. An open blue fridge with a hissing phone on the middle shelf."></p>

# Hiss

**Hiss finds the gaps around fridges, doors and windows with two phones and sound.**

Shut one phone inside and it plays a soft hiss. Slide the other round the edge. Wherever there's a gap, the hiss gets louder, and you get a map with the worst leak first. Seal it, go round again, and hear the difference.

There is nothing to install and no account. Sound never leaves the listening phone.

## Try it

**https://hiss-leaks.vercel.app**

- **One device, ten seconds:** open the site with your sound on, push the fridge door shut, then drag the phone round it. It has weight: throw it, or pull it off the seam.
- **One device, for real:** scroll to *Now try it for real*. The device hisses and listens to itself. Cup your hand over the speaker and watch the reading drop.
- **A laptop and a phone:** open *Make this the hissing phone* (bottom of the page) on the laptop, shut it in another room, then tap *Find a leak at home* on the phone.

- **Poke at the proof:** turn the television up and watch the needle not move, play the gap organ, slide the wave tank to the note where a gap sings, and open any of the 1,200 doors in the exam, mistakes included.

## How it works

1. **The hiss is a pattern.** It is 96 tones between 3 and 9 kHz with silent spaces between them. Both phones already know it, so they never need to connect. ([code.ts](src/sound/code.ts))
2. **The listener compares tones with spaces.** A television or a fan fills both alike and cancels out. Only our hiss fills one and not the other. ([meter.ts](src/sound/meter.ts))
3. **Everything is measured against the solid door.** You hold the phone to the middle first, so the make of phone and the volume don't matter. ([build.ts](src/scan/build.ts))
4. **Press at a corner, slide, let go at the next.** Position comes from when you pressed and let go. ([SlideEdges.tsx](src/app/scan/SlideEdges.tsx))
5. **A gap has its own note.** It is a thin organ pipe: its depth decides which tones slip through best, its width how freely. So the hiss is kept in twelve bands, and a small neural network reads the whole edge at once: where it leaks, how wide the gap is, and how much air that lets by. 66,000 weights, about 90 kB, running on the phone. ([ear.ts](src/scan/ear.ts), [read.ts](src/scan/read.ts))

### Where the network learned it

We needed thousands of leaky doors and had none, so we made a simulator and checked its physics against things people have measured.

- **Sound through a gap** ([gap.py](research/gap.py)): air in a narrow slit drags on its walls and swaps heat with them. Nothing in it is fitted. On six real slits measured by four laboratories, collected by [Griffin in 2018](https://sp.insul.co.nz/media/32516/ICSV25-Accuracy-of-prediction-methods-for-sound-reduction-of-circular-and-slit-shaped-apertures-Griffin-.pdf), it picks the right loudest band for five, and is 3 to 6 dB off from 1 kHz up. Three of those laboratories measured the same slit and differ from each other by 5 to 8 dB.
- **Air through a gap** (same file): the crack-flow equation of [Baker, Sharples and Ward, 1987](https://www.aivc.org/sites/default/files/airbase_2851.pdf). On 15 real cracks from their table it is typically within 4%. The worst is 50% off: the thinnest.
- **The same physics runs in your browser** ([slit.ts](src/sim/slit.ts), checked against the Python to three decimals). It tunes the organ, draws the line in the laboratory chart, and makes the sound the network guesses from. The wave tank ([tank.ts](src/sim/tank.ts)) solves the wave equation as you watch, and rings at the note the other physics predicts.
- **Whole scans** ([scans.py](research/scans.py)): all 96 tones separately, each with its own loud and quiet spots; stepped and straight gaps, wedges and crooked ones; three kinds of thing; echoing rooms, uneven hands, scraping, talking, phones that change their own volume, and busy ones that miss readings.

`python research/make_scans.py 16000 1200 500`, `research/train.py 8`, `research/export_ear.py`, then `node scripts/exam.ts` does it all again in about half an hour. The training needs numpy and torch.

Building scientists already listen for leaks. Sound detection is one of the techniques listed in [ASTM E1186](https://store.astm.org/e1186-22.html), and the German Aerospace Center tried it in [36 rooms](https://doi.org/10.1016/j.jobe.2025.114713) with a speaker indoors and a panel of microphones outside, confirming several leaks with smoke. On one row of windows the leaks stood out best from about 4 to 8 kHz; our hiss runs from 3 to 9. Hiss does a small part of that with phones people already own.

## Tested

In simulation. No real door has been scanned yet, so treat these as a promise to check, not a proof.

**Exam 1: 1,200 simulated doors, windows and fridges the network never met.** "By loudness" is our first method, which only asks how loud the hiss is.

| Width of gap | Found | By loudness |
|---|---|---|
| Under 1 mm | 85% of 1,087 | 57% |
| 1 to 2 mm | 99% of 667 | 96% |
| Over 2 mm | 99% of 876 | 99% |
| Sealed ones where it invented a leak | 2 of 194 | 7 of 194 |

A leak's middle is typically 2 cm off, and nine in ten are within 9 cm. Its width is typically within a factor of 1.3 (nine in ten within 2), and its air within 1.5 (nine in ten within 3.3). It puts the leak that loses most air first 87% of the time; loudness manages 88%.

**Exam 2: 500 harsher ones, outside anything it learned from.** It found 50%, 92% and 96%, against 21%, 74% and 92% by loudness, and invented a leak on 1 of 71 sealed ones. Here its widths are only good to a factor of 2, and its air figures are not worth trusting.

**Exam 3: from sound to map.** We turned 60 scans into real audio, a third of them with someone talking, and played them to the whole app. It found 75 of 77 gaps of 1 mm or wider and 48 of 63 thinner ones, with no leak on the 7 sealed ones.

How sure the network must be before it calls something a leak was set on 900 separate practice scans, never on an exam. Our first simulator was too kind: it had the old method finding 78% of the thinnest gaps, where this one says 57%.

## What it can't do

- Measure a gap exactly. It gives a range.
- Say what a leak costs. That depends on your weather, heating and walls.
- Find air that takes a long twisting path inside a wall.
- Replace a professional air test.

**Never block an air vent, or seal a room where gas, wood, kerosene or charcoal burns.**

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev
```

| Command | Does |
|---|---|
| `npm run phone` | Serves the built site over https on your Wi-Fi, so phones can use their microphones. They show a warning once, because the certificate is home-made. |
| `npm test` | Sound, scan and letter tests |
| `npm run test:e2e` | Drives whole scans in Chrome with a virtual door |
| `npm run exam` | Marks the first two exams. Make them first: `cd research && python make_scans.py 16000 1200 500` |
| `npm run exam:sound` | Marks the third. Make it first: `python sound.py 60 <speech.wav>`, also in `research` |
| `node scripts/make-wall.ts` | Squeezes all 1,200 exam scans into the wall on the home page |
| `studio/shoot.sh`, `world.sh`, `sets.sh` | Render the pictures in [Blender](https://www.blender.org) 5.2: the rooms, the long camera move you scroll through, and the television, organ, door and vent. Everything is built from nothing by [parts.py](studio/parts.py), with no bought models |
| `film/` | Makes the demo film: `voice.py` and `words.py` for the narration, `moves.py` for the camera, `mix.py` for the sound, `frames.py`, then `render.mjs`. Every frame is drawn from the time, by the site's own code |
| `python studio/pack.py out/final public/pictures`, `python studio/pack-moves.py …` | Shrink them for the web |

## Made with

React, Vite, TypeScript, Web Audio and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator). Fonts: [Besley](https://github.com/indestructible-type/Besley), [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License) and [Yellowtail](https://fonts.google.com/specimen/Yellowtail) (Apache 2.0). Built for GenHacks 2026. The film's music was composed in Python by GPT-6.3 Astra, which also judged the voices by ear; its hi-hats are cut from the real hiss. The narrator is "Vera" from [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) by Kyutai, made from the [CSTR VCTK Corpus](https://datashare.ed.ac.uk/handle/10283/3443), University of Edinburgh (CC BY 4.0).

[MIT licence](LICENSE)
