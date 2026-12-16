# Mull

Mull over any video: read it, ask it, and decide if it's worth watching. Turns a YouTube video into something you can read and talk to, so you get the substance and can choose to watch the good part or take the TL;DR. (Called Pod_Convo until 2026-12-12.)

The code and the spec keep the internal words Show and Episode; on screen they are Channel and Video.

## Language

**Show**:
The YouTube channel a video comes from, made of many Episodes (e.g. the Lex Fridman Podcast).
On screen: **Channel**.
_Avoid_: series, podcast (when you mean the whole channel)

**Episode**:
One YouTube video from a Show, identified by its video link: a podcast episode, a talk, a lecture, anything.
On screen: **Video**.
_Avoid_: podcast (when you mean one video)

**Transcript**:
Our own cleaned text of everything said in an Episode, labelled by speaker, always made from the Episode's audio (never copied from the platform's captions or the publisher's transcript).
_Avoid_: Captions, subtitles (those are the platform's, not ours)

**Speaker**:
One person talking in an Episode. The AI guesses each Speaker's name; the user can rename them, and two Speakers given the same name become one. An unnamed one shows as "Speaker 1", "Speaker 2"…
_Avoid_: Voice, participant

**Summary**:
A short written guide to one Episode, made from its Transcript: Worth it? (a TL;DR, who it's for, a verdict and its Parts), its Theme, Key points, Topic timeline, a short bio of each guest, what's Mentioned, and Best quotes.
_Avoid_: Overview, recap, notes

**Worth it?**:
The Summary's first part, for triage: a TL;DR of up to 3 lines, who it's for, a verdict (**TL;DR is enough**, **Watch the best part** or **Worth the full watch**) with its reason, its Parts, and a Worth it if… line when the fit is unclear. With Taste notes it is judged for this user (**For you**). Home shows the verdict as a stamp on each thumbnail (the best part with its Parts' total minutes), and its **Worth watching** filter shows only Videos worth the full watch or the best part.
_Avoid_: Rating, score, recommendation

**Part**:
One stretch of an Episode that Worth it? picks as worth watching, made of whole Transcript lines, with a few words on why. Watch the best part has 1–3; the full watch may have some for when you're short on time; TL;DR is enough has none. Never inside an Ad break. Mull adds up their total. (An older Summary's one Best part counts as one Part.)
_Avoid_: Clip, highlight, segment

**Worth it if**:
Worth it?'s one-line condition, "Worth it if …", naming the interest that would make the Video (or all of it) worth your time. Shown when there are no Taste notes, they don't cover the Video, or the fit is mixed.
_Avoid_: Caveat, disclaimer

**Taste notes**:
A few sentences in the user's own words about what makes a Video worth their time, kept on this Mac (Settings › Taste). Shared only with the Default AI they agreed to, and only when it writes Worth it? or reviews their Replies. Written by hand, drafted in a short chat with the Default AI, or changed by a Suggested change they accept.
_Avoid_: Profile, preferences, memory

**Reply** (How much was worth it?):
The user's own answer, under a Video's Worth it?, to "How much was worth it?": **All of it**, **Just parts** or **TL;DR**, with an optional reason (**Add why**). One per Video, kept on this Mac; a new one replaces it. Nothing is ever learned from what the user opens, plays or skips.
_Avoid_: Rating, vote, feedback event

**Suggested change**:
One edit to the Taste notes (an addition, a replacement or a deletion, in exact words) that the Default AI suggests after the user reviews a few Replies (**Review 3 replies**, **Ask Claude**). It changes nothing until **Use change**; **Dismiss** leaves the notes. "Nothing to change" is a fine result.
_Avoid_: Learning, auto-update

**Topic**:
One stretch of an Episode about a single subject, with a start and end time. The Summary's Topic timeline is the list of them.
_Avoid_: Chapter (that's YouTube's own list), section

**Mentioned**:
The Summary's list of things the Episode points to: the guest's own work first, then books, people, sites and the like, most important first.
_Avoid_: Sources (that's the chips on Chat answers), links, resources

**Ad break**:
A stretch of an Episode where someone reads a paid ad, or the Show plugs itself (Patreon, merch, "subscribe"). A guest talking about their own work is not an Ad break. Nothing in the Summary is taken from it. The user can turn one back into normal talk with "Not an ad".
_Avoid_: Sponsor segment, promo

**Best quote**:
A line said in the Episode, copied word for word from the Transcript, worth reading on its own.
_Avoid_: Highlight, key quote

**Chat**:
A conversation between the user and an AI about one Episode, grounded in its Transcript.
_Avoid_: Convo, Q&A, session

**Recap**:
A few lines the AI writes about what was said in one Chat. Other Chats about the same Episode can see it, and a fresh Chat starts from it.
_Avoid_: Memory, summary (that's the Episode's), digest

**Starter question**:
One of three questions the AI writes for an Episode along with its Summary, shown in every empty Chat. Clicking one asks it.
_Avoid_: Suggested prompt, example question

**Kept answer**:
A Chat answer the user chose to keep, copied with its question and its links back to the moment. It stays even if its Chat is deleted.
_Avoid_: Note, highlight, bookmark

**AI**:
Whatever answers in a Chat and writes the Summary: the user's own Claude or Codex login, or an API key they pasted in. Each Chat keeps the AI it started with.
_Avoid_: Backend, model, provider, LLM

**Default AI**:
The AI the user picked in Settings. It writes every Summary and is the one each new Chat starts with.
_Avoid_: Main AI, primary provider

**Hub**:
An Episode's home in the app, gathering its Transcript, Summary and Chat.
_Avoid_: Page, dashboard, workspace

**Margins**:
Home's two tilted grids of Episode thumbnails, either side of the heading and paste box. They start as 12 starter tiles; each new Episode's thumbnail takes one slot, so Home slowly becomes your library.
_Avoid_: Collage (that's Setup's), wallpaper
