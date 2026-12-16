# Pilot credits

## Episode 28

Audio and photograph by NASA, *Houston We Have a Podcast*, episode 28, [3 Weeks in a Capsule](https://www.nasa.gov/podcasts/houston-we-have-a-podcast/3-weeks-in-a-capsule/), 19 January 2018. Gary Jordan interviews crew systems engineer Jessica Vos. **Not endorsed by NASA.**

- The [photograph of the Orion docking hatch evaluation at Johnson Space Center](https://www.nasa.gov/wp-content/uploads/2018/01/28127531854_20bffd31b0_k.jpg) is the episode page’s image. It supplies the thumbnail, player, Worth it? title card and Talk to it episode tag. Only Mull’s own mark identifies the guides. See [NASA’s media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
- All three interview cuts use the [original NASA MP3](https://www.nasa.gov/wp-content/uploads/2023/07/ep28_3_weeks_in_a_capsule.mp3). The NASA page marks music around the opening and closing. The selected passages were checked by ear. Only interview speech and reactions are used. No opening montage, theme, news audio or closing music.
- **Worth it?** jumps from the Best part at 29:17 to Vos’s explanation at 29:50.32–29:52.90. **Talk to it** plays 32:49.45–32:55.81 on sleeping arrangements, then 03:17.10–03:25.42 on cabin volume. The web MP3 and syndicated feed have different durations. These time chips refer to the web MP3.

The pasted URL identifies a fan upload by ALLI Nasa. It appears only as text. The capture uses NASA’s programme name, date, [feed description](https://feeds.megaphone.fm/nationalaeronauticsandspaceadministration1776343825) and photo in a local library. No media, metadata, thumbnail, embed or traffic came from YouTube.

## Screen capture and edit

[Seed](seed.py) runs this checkout’s speech recognition, speaker labelling, name guesses and two Summary passes, without SponsorBlock hints. [Chat](ask.py) uses Mull’s own Chat prompt, Claude helper and quote checks. The original recording supplied the verdict, TL;DR, Best part, Starter questions, Chat reply and time chips. The Worth it? edit keeps the original screen recording under the new title and breadcrumb. For the shorter Chat opening, [replay](replay.py) restores the portions of the Transcript and Summary used on camera. Transcript starts come from Mull. Excerpt ends are estimated for playback. The question on screen drops the formatting request “One line each.” The answer and both time chips are unchanged. [Capture](capture.mjs) replays the recorded results through the local server and the real web interface. Mull checks citations again and writes the Kept answer. Progress percentages, pauses and the streaming pace are staged. The local player receives the seeks. The edit adds a time display and waveforms measured from the NASA speech.

## Sound and graphics

**Voice: elevenlabs.io** · George, Eleven Multilingual v2. Non-commercial use only. The [voice selector](voices.mjs) uses the [promo voice tool](../promo/voice.mjs) to audition George and Eric on the same line. George reads both pilots in one take each. No voice cloning, sound effects from ElevenLabs or purchased credits. Before sharing, see [ElevenLabs’ publication terms](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform). Free-plan narration requires attribution in the published title as well. These files are for private review.

The bed is a retimed version of Mull’s original [Just Right](../promo/score.py). [Mix](mix.py) synthesizes the clicks, zoom swells and two-note Keep chime from oscillators and seeded noise. It ducks the bed under George and again under the interview.

The edit adapts the [promo](../promo/index.jsx) pointer, palette and timing. Mull’s [Mulled mark](../site/mockups/signal/mull.svg) and interface are from this [MIT-licensed project](../LICENSE). Inter, Inter Tight and JetBrains Mono come from Fontsource under the SIL Open Font License 1.1. See [font notices](../site/mockups/signal/fonts.txt) and [tool credits](../promo/CREDITS.md#music-and-graphics).
