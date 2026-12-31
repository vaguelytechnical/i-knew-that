<p align="center"><img src="docs/pictures/banner.jpg" alt="I Knew That! The Big Buzzer Quiz" width="100%"></p>

# I Knew That!™ The Big Buzzer Quiz

**Host your own TV Quiz!** Got any old PlayStation Buzz! buzzers lying about? If you're browsing this repo, then you probably do. Plug them into a PC, and plug the PC into your TV. No buzzers? You can use your phones!

Everybody says "I knew that!" *after* the answer comes up. Now they've got to prove it.

**⬇ [Download the game](https://github.com/VaguelyTechnical/i-knew-that/releases/latest/download/I-Knew-That.zip)** (free)

**▶ [Watch it in action on YouTube](https://www.youtube.com/watch?v=WXTbD9EBihM)** (2 minutes, with real buzzers)

| | |
|---|---|
| ![The lobby](docs/pictures/1.png) | ![A question](docs/pictures/3.png) |
| ![The scoreboard](docs/pictures/4.png) | ![The control panel](docs/pictures/2.png) |

## What it does
- **Up to 20 players**, on PS2 or PS3 Buzz! buzzers (wired or wireless), phones, or both.
- **Four ways to play:** Classic, Buzz If You Know, Fastest Finger and Pass the Bomb. (More game modes are planned.)
- **Four mini games:** 10 Second Challenge, Reaction Race, Button Mash and Colour Memory.
- **A control panel for the host**, on any tablet, phone or PC. Excellent flexibility for hosting quizzes big or small.
- **Questions from OpenTDB & The Trivia API**, or your own quizzes with pictures, sound and video, made in the built-in quiz builder.
- **The whole show:** curtains, spotlights, music, a game show announcer, scoreboards, tie-breakers and a podium.
- **Easy updates:** it tells you when there's a new version, and one button installs it.
- **Teams, player presets, themes** (there's a Christmas one) and a history of who won.

## What you need
- A PC with [Node.js](https://nodejs.org) 18 or newer. Windows is the easiest; Mac and Linux work too.
- A TV or projector.
- Buzz! buzzers with their USB lead or dongle, **or** phones on the same Wi-Fi. (Support for quiz buzzers from other consoles and systems is planned.)

## Get it going
1. Install **Node.js** (the LTS one) from [nodejs.org](https://nodejs.org).
2. **[Download the game](https://github.com/VaguelyTechnical/i-knew-that/releases/latest/download/I-Knew-That.zip)** and unzip it.
3. Open the folder and double-click **`start-windows.bat`**. The first time, it downloads a few small parts, so it needs the internet. (Mac or Linux: run `npm install`, then `npm start`.)
4. The audience screen opens in your browser. Drag it to the TV and **click it once** for full screen and sound.
5. On a tablet or phone on the same Wi-Fi, type the address shown in the bottom corner of the audience screen. That's the **control panel**.
6. Press **Start the show**.

Five quizzes come with it. Everything else is in the **[manual](MANUAL.md)**: game modes, making quizzes, phones, sounds, themes, and a USB stick that turns a small PC into a quiz box.

## What it shares
The first time you open the control panel, it asks if you're happy to share when you play. **Nothing's sent unless you press Yes.** If you do, it tells me:
- that the game's been started, or a quiz has been finished
- which version it is
- which country it came from

I'll use it for writing new quizzes to come with the game, making quizzes that suit the countries people play in, and seeing which days are most popular for a quiz, so I know what to work on next.

That's all. It never sends names, scores, questions, your PIN, or anything that says who you are, and I don't keep your internet address. Turn it on or off whenever you like in **Settings > About**. The code's in [`app/host/sharing.js`](app/host/sharing.js).

## Who made it
Designed by **[Vaguely Technical](https://github.com/VaguelyTechnical)**. The code was written with AI (Claude). The announcer's voice (ElevenLabs) and the lobby music (Suno) are AI too.

I know that you might instantly call it AI slop... but I'm not a developer. I'm a photo lab technician and designer with an idea, and Claude helped! Not all of the project is AI though. Almost all of the graphics were created by me, by hand, and most of the music in the game is by Kevin MacLeod (so you'll probably recognise that).

Of course, as the project grows, I'll be looking into slowly making everything human-written, and having the announcer voiced by a human... but for now, I think what's been created is great!

Everybody whose work is in the game is thanked in **[CREDITS.md](CREDITS.md)**.

## Want to help?
I'd love some. You don't have to be a developer: I'm after people who know JavaScript, someone with a good game show voice to replace the AI announcer, anyone with quiz buzzers from other consoles, and people who like writing questions. Or just try it and tell me what breaks.

**[How to help](CONTRIBUTING.md)** says where to start.

## What you can do with it
Play it, change it and share it for free, as long as it's **not for making money**. That's the [PolyForm Noncommercial licence](LICENSE.md).

The name, the logos and the artwork aren't part of that. If you make your own version, please give it your own name and logo. The music, sounds, fonts, questions and display driver each have their own licence, listed in [CREDITS.md](CREDITS.md).

The online questions come from [The Trivia API](https://the-trivia-api.com) and [Open Trivia DB](https://opentdb.com). Both are free for home use and need no sign-up, but The Trivia API charges for commercial use.

I Knew That! isn't made, approved or supported by Sony. PlayStation and Buzz! are Sony's trade marks.

© 2026 Vaguely Technical
