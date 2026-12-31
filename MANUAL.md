# I Knew That! manual

Everything the game does, and how to change it. New here? Start with [README.md](README.md).

## What's in the folder
| Folder | What it is |
|---|---|
| `README.md` | The front page. |
| `quizzes` | Your quizzes, in category folders (General Knowledge, Geography, ...). See `quizzes/HOW-TO-MAKE-A-QUIZ.txt`. |
| `sounds` | Music, sound effects and buzzer sounds. See `sounds/HOW-TO-ADD-SOUNDS.txt`. |
| `themes` | How the audience display looks: one folder of pictures per theme. See `themes/HOW-TO-MAKE-A-THEME.txt`. |
| `players` | Player presets (names and buzzer sounds). |
| `alpine-stick` | The quiz stick: a USB stick that turns a small PC into a quiz box. |
| `app` | The game itself (you don't need to change anything in here). |
| `data` | Made by the game: this PC's settings. |

Everyone whose work the game uses is listed in `CREDITS.md`.

## Setup (once)
1. Install **Node.js 18 or newer** (LTS) from nodejs.org.
2. Plug in your Buzz dongle(s). You can use up to 5 sets (20 players), wired or wireless, and phones too, up to 20 players in all. The start screen shows one seat per handset (4 per set); phone players pop up as they join. With nothing plugged in it asks for Buzz! controllers.
3. **Windows:** double-click `start-windows.bat`. The first run installs what it needs.
   **Mac/Linux:** run `npm install`, then `npm start`.

The audience display page opens as a tab in your browser automatically. Drag it to the audience display and **click once** to go full screen and turn the sound on.

## The quiz stick (a PC that only plays the quiz)
A USB stick that turns a small PC (made for the HP 260 G1 Desktop Mini) into a box that only plays I Knew That! It runs Alpine Linux from memory, and nothing is installed on the PC itself. Write it with Rufus, press the PC's power button, and the quiz appears full screen on the audience display with sound. Phones and tablets join the stick's own Wi-Fi (a USB Wi-Fi adapter) and the host panel is at `192.168.4.1`.
See `alpine-stick/HOW-TO-USE-THE-STICK.txt`. On the host panel, **Settings > This unit** then changes the Wi-Fi name and password, picks the sound output and volume, installs updates and quiz packs from a zip file, restarts the audience display, and restarts or shuts down the PC. Changes are saved back to the stick within a minute. The stick isn't in the download: `alpine-stick/build-image.sh` makes its image (`buzz-quiz-stick.img`) on a Linux PC.

## Running a quiz
1. **Host:** on the tablet, type the address shown in the bottom-right corner of the audience display, for example `192.168.1.20:3000`, into the browser. The address is also printed in the console window.
2. **Players:** press the red buzzer to join. Each joined buzzer lights up. Any handset that never presses red (like a broken one) is ignored.
   - On the tablet, a player's row flashes yellow whenever they press a button, so you can see who is who and type their name into the box.
3. **Set up** on the host panel:
   - Choose **Online quiz** (new questions from the internet) or **Custom quiz** (your own quiz files). Only the options for the one you pick are shown.
   - Pick the difficulty, category and number of questions (online), or the quiz (custom). Then pick the game mode and timer.
   - The yellow **You're about to play** box sums it all up. Press **Load quiz**.
4. **Start screen:** the audience display shows the quiz name, the rules and the players.
   - The host panel shows the rules to read out, where the questions came from, and a preview of question 1.
   - **Late arrivals can still join** by pressing red. New players get an orange name box on the host panel.
   - **Show the rules full screen** puts the rules on the audience display, big and clear, with the buttons to press and the points. Press it again (or start a question) to go back.
   - **Practice question (no points)**: a very easy warm-up question, so everyone learns the buttons. Play as many as you like (**Another practice question**), then start for real.
   - Press **Start first question** when everyone's ready.
5. **Each question:**
   - Read it out, then press **Show answer** to reveal answers A–D one at a time.
   - The buzzers stay locked until you press **Unlock buzzers**. Any press before that is ignored.
   - When everyone has answered, or the time runs out, the right answer is revealed.
   - Players who join between questions start on 0 points.
6. **Scoreboard:** every few questions (you choose how often in **Game mode**), the audience display shows the scores so far. Players slide up and down to their new places, with how many points they've gained and how many places they've moved, and a line at the top says how it's going. **Skip the scoreboard** goes straight on instead, and **Show the scoreboard** shows it after any answer. **Settings > Quiz and scores** can stop it coming up by itself.
7. **Tie-breaker:** if two or more players are level in first place at the end, the audience display announces a tie-breaker.
   - The tied players play sudden-death questions in Classic style, and only they can buzz in.
   - The first to buzz in and get it right wins 100 points and first place. A wrong answer lets the other tied players have a go.
   - If nobody gets it, another tie-breaker question follows. **End quiz** stops it and they share first place.
   - Turn it off in **Game mode** if you'd rather they always share.
8. **Final scores:** the audience display shows the podium, with confetti raining the whole time, moving spotlights and disco lights flashing to Who Likes to Party (`music/final`).
9. **Next quiz:** puts up a screen with everyone's stats (points and wins tonight, right answers, quickest right answer, and their record from Results) while you choose another quiz. The buzzers are off, unless you press **Let people join**. **Play this quiz again** and **Back to the lobby** are there too.

**The areas at the top** of the host panel, each with its own colour, can be opened at any time, even mid-quiz:
- **Quiz:** choosing and running the quiz. During a question it shows the right answer, who buzzed first (and second, and third), who's still pressing, and the scores in order.
- **Players:** everyone's name, buzzer sound, team and score. Type a score, or use -100 and +100 (the audience display plays a little trill, up or down). **X** removes someone and **Remove all** removes everyone, with an **Undo** button instead of an "are you sure?". Presets, the buzzer test and teams are here too.
- **Mini games**, **Builder** (your own quizzes), **Results** and **Settings**.

The big green button at the bottom of the host panel is always the next step, and Space or Enter presses it. The box beside it says what's happening and what to do next.

## Modes
- **Classic:**
  - When the timer starts, the first player to press their **red** buzzer gets to answer, with a few seconds to pick a colour (set on the host panel).
  - A right answer scores 500 and the answer is revealed.
  - A wrong answer (or running out of time) crosses that answer out, and **anyone else** can buzz in to steal. That player can't buzz again on this question.
  - A right steal scores 500. A wrong steal moves on to the reveal.
- **Buzz If You Know:** everyone answers with a colour, and every correct answer scores 500.
- **Fastest Finger:** everyone answers with a colour, but the points on offer count down from 1000 to 100 while the clock runs.
- **Pass the Bomb:**
  - One player holds the bomb, and only they can answer. All four answers show straight away.
  - A right answer scores 100 and passes the bomb to the next player. A wrong answer keeps it. The next question comes up by itself.
  - Each bomb has a secret fuse of 20 to 40 seconds and ticks faster as it burns down. When it goes off, the holder loses 300 points (never below zero).
  - Choose 3, 5, 8 or 10 bombs per game. If a quiz runs out of questions, they come round again in a new order.

## Mini games
Open **Mini games** at the top of the host panel (before or after a quiz) and pick a game, and its rules go up on the audience display. Players who haven't joined can still press red to join. Play as many rounds as you like, switch to another game between rounds, and press **Back to quiz** when you're done. They don't affect the quiz scores, and each ends on a podium. Phones can play too.
- **10 Second Challenge:** "Get ready", then beeps for 3, 2, 1 and GO. Everyone closes their eyes and counts 10 seconds in their head, in silence (the music stops and no clock is shown), then presses any button. When the last player presses, the music comes back and the podium shows everyone's places and times. Closest to 10.00 seconds wins.
- **Reaction Race:** "Get ready", then "Wait for it..." for a random few seconds. On **GO** the screen flashes green, it beeps and every handset lights up: press red as fast as you can. Press before GO and it's a false start (out of that round). The fastest time wins, to a thousandth of a second. Phones are a touch slower than buzzers, because of the Wi-Fi.
- **Button Mash:** 3, 2, 1, GO, then 10 seconds to press red as many times as you can, with Hot Pursuit (`music/bomb`) playing and everyone's bar racing across the screen. A whistle ends it; most presses wins.
- **Colour Memory:** the audience display lights up a sequence of colours, each with its own note, starting with 3. Then everyone at once presses the same colours on their buzzer, in order (the handset light is on while it's your turn). A wrong colour or running out of time and you're out; everyone else goes through to the next round, with one more colour. The last player in wins (on your own, keep going until you get one wrong). The host panel shows the sequence too, so you can check.

## Teams
In **Players**, press **Teams** (next to **Individuals**).
- Choose 2, 3 or 4 teams and type their names. Teams are Pink, Teal, Purple and Lime to start with.
- Pick each player's team from the drop-down in their row, or press **Shuffle teams** to mix everyone up evenly. Late arrivals join the smallest team.
- A team's score is all its players' points added together. The host panel warns you if the teams are uneven, because a bigger team can score more in Buzz If You Know and Fastest Finger.
- On the audience display, each podium has its team's colour. Team totals sit above the podiums during questions, and the leaderboard, pause screen and final podium show teams (with their players' names).
- A tie-breaker is between the tied teams: any of their players can buzz in.

## Curtains (the opening)
The game starts with the curtains closed on the audience display: red curtains in the dark, with a few dim spotlights drifting slowly over them, in silence. They stay like that until you're ready.
- **Start the show** (the red button at the top of the host panel) fades those spotlights out and shows the studio's name for a few seconds in the dark, with its own little sound. Then the opening plays: the lobby music (`sounds/music/lobby`) starts from the top, brighter spotlights roam over the curtains and gather on the logo, and 12 seconds into the music the curtain flies up on the lobby. Put the big moment of your music at 12 seconds.
- **Close the curtains** (**Settings > Audience display**) slowly fades everything to black, waits 3 seconds, and closes the curtains again, ready for another **Start the show**.
- The curtains are always red, whatever theme is chosen (the logo on them is the theme's).
- Until you press **Start the show**, nothing can start. **Players** (so you can hand out a buzzer preset before the curtain goes up: see Player presets), **Results** and **Settings** still work, and its big button is **Start the show** (or press Space). The buzzers and phone buttons do nothing and their lights are off, so nobody can join or make a noise, apart from claiming a buzzer while you hand out a preset. Closing the curtains again later does the same.
- In an ordinary browser (not the quiz stick), click the audience display once to allow sound.

## Player presets
Set up the buzzer players before the curtain goes up: names and buzzer sounds, with nobody swapping handsets.
- Presets are text files in the `players` folder, one player per line: `Gran, Choir` (name, then the buzzer sound's name from `sounds/buzzers`, without the .mp3). Leave the sound out and they get a free one. `players/Example family.txt` shows how.
- On the host panel, in the lobby: **Players > Presets > Load**. The audience display then calls each name in turn, big: **"Gran, press your red buzzer"**. Whoever it is picks up any free handset and presses red: that handset is theirs, and they hear their buzzer sound. Then the next name, until everyone has one.
- While handing out, the host panel has **Back** (the wrong person pressed), **Skip** (they're not here) and **Stop**.
- **Save** in Presets saves the buzzer players you have now as a preset.
- Presets are for the buzzers (phones set themselves up). If a preset has more players than there are handsets plugged in, it says how many more buzzer sets to plug in.

## Practice question
On the start screen, press **Practice question (no points)** whenever you want one. Everyone gets a very easy warm-up question (like "What colour is a banana?"). It's played like a normal question so everyone learns the buttons, but nobody scores. After it, play another or start question 1.

## Music and sounds (optional)
Everything goes in the `sounds` folder, and every file is optional (anything missing uses the game's own beeps, or silence for music). The full list is in `sounds/HOW-TO-ADD-SOUNDS.txt`:
The game comes with music: Kevin MacLeod's tracks for quizzes and Pass the Bomb, and lobby and countdown music made with Suno (credited on the lobby; see `CREDITS.md`). Replace any of it with your own.
- `music/lobby` plays in the lobby only. It's also the music for the curtain-up opening (see Curtains).
- `music/leaderboard` plays on the leaderboard (from the top each time) and `music/final` on the final scores. The disco lights flash on their beat: the tempo of each is in `music/beats.txt` (138 and 117 beats per minute), so if you swap one for another track, change its line there.
- **Quiz music** goes in `music/quiz/`, as many tracks as you like. Each quiz picks one at random (never the same as the quiz before) and loops it until the quiz ends. Lobby and quiz music fade into each other.
- Music plays straight from the file, so tracks can be any length.
- **Countdown music** goes in `music/countdown/10 seconds`, `20 seconds` and `30 seconds`, with as many tracks in each as you like.
  - When the buzzers open, a random track from the folder matching the answer time plays, lined up so it ends exactly as the timer hits zero.
  - The tablet marks which answer times have countdown music. Any folder named with a number works, e.g. `15 seconds`.
  - If there's no folder for the chosen time, the nearest longer track is used, joined part-way through.
  - In Classic, the countdown music stops the moment someone buzzes in. While they pick their answer, `music/bomb` (Hot Pursuit) plays from the start, and a fresh countdown track plays for a steal.
- `music/answering` is used while the buzzers are open when there's no countdown music for that answer time.
- `effects/right` and `effects/wrong` play for each player's right or wrong answer. Spare ones to swap in are in `effects/spare`.
- **Pass the Bomb:** `music/bomb` loops through the whole bomb game, `effects/tick` loops while a bomb is lit and speeds up as the fuse burns down, and `effects/explode` is the explosion (the bomb music dips under it).

**The announcer** is a voice that calls the big moments: handing out a preset's buzzers (even with the curtains closed), the welcome as the curtain goes up, players joining, the game mode, the last question, steals, tie-breakers, the bomb, mini games (their rules the first time, then the result), each message on the leaderboard, and the final scores. **Show the rules full screen** has him read them out, and each rule lights up as he gets to it. The podium is revealed third, second, then first as he says it, with a drum roll before the winner, and players' phones and buzzer lights wait so they don't give it away.
- His lines are sound files in `sounds/announcer`, named after the moment and a number: `lead-new-1`, `lead-new-2`... One is picked at random each time. Add more by using the next number, or delete any you don't like (a moment with no file stays silent). `sounds/HOW-TO-ADD-SOUNDS.txt` lists the moments.
- The music dips while he talks, and he stops at once if you move on or pause. Turn him off in **Settings > Sound and announcer**.

**Buzzer sounds** go in `sounds/buzzers/`, with any file names (e.g. `Air horn.mp3`). The game comes with 20.
- Each player is given a different one when they join.
- The host can change a player's sound on the tablet (and press **Play** to hear it).
- A player's sound plays whenever they press their red buzzer, including when they buzz in during Classic.
- Pressing for fun (in the lobby, on the start screen, or before a mini game starts) plays each player's sound at most once every 2 seconds (or once it has finished, if it's longer), and no more than 3 sounds at once, so a room full of buzzers doesn't get too loud. Every press still lights up the player's seat. Buzzing in during a question always plays the sound.

**File types:** Opus (`.opus`) is best for music: much smaller than MP3 for the same sound. MP3, .ogg, .m4a, .wav and .flac work too. Keep sound effects and buzzer sounds as MP3, because phones play them and some phones can't play Opus. The name matters (`lobby`, `bomb`, `right`), not the file type; if there are two versions, the newest file is used.

**Credits:** music by Kevin MacLeod (and anything else licensed CC BY) must be credited. Put the credits in `sounds/credits.txt`: each line that doesn't start with `#` shows in the small print on the audience display's lobby (8 lines at most).

**Sound controls** are in **Settings > Sound and announcer** (the last one is under **Audience display**):
- **Start music / Restart music** reloads all the sound files on the audience display and starts them. Use it after adding new files, or if the music stops.
- **Quieter, Louder and Mute** control the volume.
- **Open sound-enabled audience display window** opens the audience display in a separate Chrome or Edge window that can play sound without anyone clicking it. It's handy if the audience display tab is blocking sound; close the old tab afterwards.

Browsers only allow sound after a click, so **click the audience display once** after it opens. While sound is blocked, the audience display shows a yellow "Sound is off" banner, and the tablet shows a red "Sound blocked" warning.

## Phone controllers (optional)
Players without a Buzz handset can use their phone instead. Turn on **Players can use their phones** in **Settings > Buzzers and phones**.

1. The audience display lobby shows a QR code. Players scan it and get a Buzz-style controller on their phone (a big red buzzer and the four colours).
2. **Phones must be on the same Wi-Fi as the PC.** Players join the Wi-Fi first (on the quiz stick, its name and password are shown next to the QR code), then scan the code. The buzzer opens in the phone's own browser.
3. Players press red to join, just like a real buzzer. Their phone's red buzzer lights up whenever a real one would.
4. On the phone, players type their own name and pick their own buzzer sound (tap a sound to hear it; sounds other players already have are greyed out). Tap your name at the top to change either, in the lobby, on the start screen, at the leaderboard or at the end.
   The phone follows the game: the quiz coming up, the question, the answers on the coloured buttons, your result, the leaderboard, the pause screen and the final scores. It flashes full screen when someone buzzes in, when the bomb comes to you and when it goes BOOM. The big red button says Buzz, and the handset looks the same on every screen.
   Phones buzz in your hand (Android; iPhones don't allow it): buzzers opening, your turn, the last 3 seconds, right and wrong, a heartbeat that speeds up while you hold the bomb, BOOM, and 3-2-1-GO in the 10 Second Challenge. They also play short sounds, never music: right and wrong (the PC's own right/wrong files if it has them), quiet bomb ticking, the explosion (explode file), your turn, the bomb arriving and winning. The speaker button at the top turns phone sounds off. Joining makes the page full screen on phones that allow it.
5. Phone players show a **Phone** tag on the tablet. They count towards the 20 players, and you can name them and give them buzzer sounds like anyone else.

The address under the QR code also works if a camera can't scan it. If a phone reloads or loses connection, it comes back as the same player.

Phones go over Wi-Fi, so they can be a few hundredths of a second slower than USB buzzers. That only matters in Fastest Finger and Classic.

## Host extras
- The host panel is made for a PC screen. Everything fits on one screen with no scrolling, down to a small laptop, even with 20 players (the rows get slimmer past 12). Only the quiz builder's list of questions scrolls.
- On a tablet, a part of the screen may scroll while the bottom bar stays put.
- **On a phone** it's one column:
  - the six areas are at the top, and the set-up has tabs of its own (**Questions**, **Game mode**, **Players**);
  - the countdown is the number at the left of the bottom bar, with a coloured line along its top;
  - beside the big button there's one extra button (usually **Pause quiz**) and **More**. **Skip question** and **End quiz** are always under More, out of the way of your thumb;
  - tap the box at the bottom to read all of it; tap **What's happened** to open the list;
  - the quiz builder shows your list of quizzes, or the quiz you're changing (**All your quizzes** goes back).
- **Old tablets and phones work too**, back to Android 4.4 (a Galaxy Tab 4, say) and iOS 8, in the built-in browser or Chrome.
- **Keep the screen on:** phones and tablets don't dim or lock while the host panel is open (Settings > Host control). Older browsers can't do this, so turn up the screen timeout in the device's own settings instead.
- If the phone or tablet goes to sleep, the panel reconnects as soon as you wake it.
- During a question you see:
  - a **big countdown**, including the few seconds a player has to answer in Classic;
  - who has answered, and whether they were right;
  - a **What's happened** list;
  - the **next question and its answer**, so you can get ready.
- **If the Wi-Fi drops out**, the host panel goes dark and says so within about 4 seconds, and comes back by itself. Presses made while it's gone don't pile up: one step of the quiz only ever takes one press. Phones used as buzzers do the same.
- **Stop early buzzing** (Settings > Buzzers and phones): for Classic and tie-breakers, a countdown (3 to 10 seconds) before the buzzers unlock. Press too early and the audience display says who it was, and the countdown starts again. Three times on one question and that player is out of it. Steals get a 2 second countdown. **Unlock now** skips the wait.
- **Buzzers unplugged:** if a set comes unplugged for more than 4 seconds, its players are set aside with their scores. Plug it back in and they carry on.
- **Settings > Quiz and scores:** whether each quiz starts from 0, the total for the night, the automatic scoreboard, and showing the answers one at a time (On: press Next to show each answer. Off: all the answers appear with the question, and Next starts the timer).
- Your settings and volume are remembered next time you start the game.
- **Buzzer test:** press **Test buzzers** in **Players**, between quizzes.
  - **All on**, **Cycle through** (each handset lights in turn, in order), **Flash** or **All off**. Click a handset to light just that one, to find out which is which.
  - Press any button on a handset and it shows on the panel, with its colour, so you can check every button works.
  - While the test is open, presses don't join players or answer, and the game leaves the lights alone. Close it with **Close**, **Esc** or by starting the quiz. It also closes by itself after 10 minutes.
- Rename or remove players, and change their buzzer sounds (picking one plays it), teams and scores, at any time in **Players**.
- **Undo** puts back the last player (or everyone) you removed.
- **Pause** (button on the host, or the **P** key on the host or audience display PC) at any point from the start screen to the last answer:
  - The audience display shows a pause screen with the scores so far.
  - The buzzers are locked, and the countdown music stops.
  - If the timer was running, it freezes and carries on from the same second when you press **Resume quiz**. Space also resumes.
- Skip a question, stop the timer early, or end the quiz. **End quiz** and **Reset scores** happen straight away, with no "are you sure?".

## Host PIN (one host at a time)
- The first time anyone opens the host panel, it asks them to **choose a host PIN** (4 to 8 numbers). Do that on your own phone or tablet before the guests arrive.
- After that, a phone or tablet types the PIN once and remembers it. Players can't open the controls without it.
- **Only one phone or tablet controls the quiz at a time.** Any other that knows the PIN sees "*Samsung tablet* is the host" (or whatever yours is called), with **Ask to take over**:
  - the host gets a pop-up: **Hand over** or **Keep control**;
  - if nobody answers in 30 seconds (the phone left on a table, say), the one asking takes over;
  - if the host's phone or tablet has gone (switched off, asleep, out of the Wi-Fi), it's **Take control**, straight away.
- The host can also hand over from **Settings > Host control**: other phones and tablets that know the PIN are listed there. That's also where you change the PIN, give this phone or tablet a name, or let go of control.
- A phone or tablet that isn't the host sees nothing of the game, so the host panel can't be used to peek at the answers. The quiz builder and the results only answer the host.
- The PC that runs the game never needs the PIN (open the host panel on it, at `localhost:3000`).
- **Forgotten the PIN?** Delete `data/host.json` in the game folder (on the quiz stick: `buzz-quiz\data\host.json`), then choose a new one. Or change it from the host panel on the PC that runs the game.

## Results history
- Every quiz is saved when it ends: when, which quiz, the game mode, everyone's place and points, and who won. A quiz ended before the first question isn't saved.
- **Results** at the top of the host panel lists them, newest first, with everyone's total for tonight. Tap one to see everyone's scores. Deleting one, or clearing them all, needs a second tap.
- **Download as a spreadsheet** gives a spreadsheet (CSV) that opens in Excel: one row per player per quiz.
- **Hall of fame:** the audience display lobby shows the last winner and who has won most, in the bottom-left corner (it hides itself if the lobby is too busy for it). Turn it off in **Settings > Audience display**. The podium also says "First win!" or "3rd win" under the winner.
- A win counts for each person by name, so keep names the same from quiz to quiz ("Player 3" doesn't count). In a team quiz, everyone in the winning team gets a win.
- Every quiz starts from 0 (Settings > Quiz and scores). With that switched off, scores carry on until you press **Reset scores**, and the winner is whoever tops the podium.
- They're kept in `data/results.json` (the last 500).

## Keyboard on the PC
- **Space / Enter / →** = next. **Esc** = stop the timer. **P** = pause or resume.
- More than 8 players: during questions they line up down the left-hand side instead of along the bottom, and the leaderboard uses two columns.
- After each question, every player's name plate turns the colour they picked, with a green ring if they were right and a red ring if they were wrong. Each answer shows how many picked it.
- Names, answers, questions and titles shrink to fit their boxes, so long ones never spill out.
- Classic mode and the tie-breaker: when someone buzzes in, their name fills the audience display for 1.5 seconds. Their answer time starts after it.
- Keyboards can't play: players need buzzers or phones. (Only when testing with pretend buzzers, `BUZZ_FAKE=1` to `5` sets, keys `1`–`4` and `Q W E R`, `A S D F`, `Z X C V`, `G H J K` press those.)

## Themes (how the audience display looks)
Everything you see on the audience display that isn't text is a picture in the `themes` folder: the background, the logo, the buzzer domes, the name boxes, the question panel, the answer bars and buttons, labels, tiles, leaderboard rows, the podium blocks and so on.
- `themes/default` is the red theatre: velvet curtains drawn back with gold tie-backs, a swagged pelmet, a dark stage, and red and gold name boxes and podiums.
- `themes/purple` is the purple studio (the default look before the theatre).
- `themes/christmas`: a snowy night with fairy lights and Christmas trees, and snow falling behind everything. Name boxes and answer bars have snow on top, the question box has holly, and the pause sign is two candy canes.
- `themes/emerald` is a simple example, made by recolouring a few of the default pictures.
- The buzzer domes and the four answer colours stay the same in every theme, because they match the handsets.
- In the default theme the curtains sway gently, as if there's a breeze behind them (`--curtain-sway` in its `theme.css`: 0 keeps them still, 2 sways twice as much). The lobby also has warm white spotlights roaming behind everything, little sparkles twinkling on the logo, and a letter of the neon logo that flickers now and then (`--neon` in `theme.css`: 0 stops it).
- The moving extras (falling snow, the swaying curtains) stop during questions and the pause screen. If the audience display PC feels slow, turn them off in **Settings > Audience display**.
- To make your own, copy the `default` folder, rename it, and change the pictures (keep their names; any of .webp, .png or .jpg works). A theme only needs the pictures it changes: the rest come from `default`.
- Pick the theme in **Settings > Audience display**. It changes straight away.
- Each theme can also have a `theme.css` for text colours, fonts and anything else.
- `themes/HOW-TO-MAKE-A-THEME.txt` lists every picture, its size and what it's for, and explains how the boxes stretch to fit.

## Questions and difficulty
Pick one of four levels on the tablet. All of them pull fresh questions from free online databases, so **online quizzes need the internet**:

| Level | Where the questions come from |
|---|---|
| **Super easy** | The Trivia API, easy questions. The family filter is on, obscure questions are left out, and the categories are kid-friendly. From each batch of 50, the game keeps the simplest-looking ones (short questions, short answers, no dates or numbers). |
| **Easy** | The Trivia API, easy questions, with the family filter on and obscure questions left out. |
| **Normal** | Half from The Trivia API (medium) and half from Open Trivia DB (easy). |
| **Expert** | Half from The Trivia API (hard) and half from Open Trivia DB (medium). |

If one batch from The Trivia API doesn't have enough new questions (big quizzes, or lots of games in one evening), the game asks again, up to four times, then tries Open Trivia DB. It remembers what it has already asked this session, so repeats are rare. If The Trivia API doesn't work, Open Trivia DB is used instead (it has no food category). For Super easy and Easy, if the sites run short of simple questions in a category, the built-in children's questions (`app/questions/built-in`) top them up.

**No internet?** The host panel says so, and **Load quiz** stays grey for online quizzes: play one of your own quizzes instead (Custom quiz), which works without the internet. The game checks the question sites every 30 seconds while they can't be reached, so plugging in a network cable is noticed by itself. **Check** (under the categories) checks straight away.
- The start screen on the host panel says where the questions came from. **Try online again** fetches them again.

Questions come from [The Trivia API](https://the-trivia-api.com) (CC BY-NC 4.0, free for non-commercial use) and [Open Trivia DB](https://opentdb.com) (CC BY-SA 4.0). They're credited on the lobby screen.

## Quiz builder
Make your own quizzes on the host panel: press **Quiz builder** at the top (or **Make or change quizzes** under Custom quiz).

With more than one quiz, both quiz lists (under Custom quiz, and in the builder) have a **search box**. Type any words from the quiz name; Esc clears it.

- **New quiz**, then give it a name. Everything saves by itself as you type.
- Each question can be:
  - **Regular:** words only.
  - **Picture:** a photo shows on the audience display next to the answers. On a tablet or phone you can pick one from your photos or take one.
  - **Video or sound:** a clip plays on the audience display when you press **Play the clip**, and the music goes quiet while it plays. You can set where it starts and stops. MP4 videos and MP3 sounds work best.
- Fill in 2 to 4 answers and tick the right one.
- **Fill empty answers from other questions** writes the wrong answers for you, using the right answers to your other questions (same kind of question first). It's handy for picture rounds: type just the right answer for each picture, then fill the rest.
- Each question says **Ready** or what it still needs. Unfinished questions are skipped when you play, so you can play a quiz while you're still working on it.
- **Move up / Move down** reorders questions. **Delete** has an **Undo** for a few seconds.
- **Play this quiz** picks it and takes you back to the set-up.
- **Credit** and **Credit link**: who wrote the questions (or took the pictures) and the page they came from. Fill them in for any quiz made from someone else's work: the game shows the credit with the quiz.
- **Delete this quiz** moves it to `quizzes/deleted` on the PC, so you can get it back.

Pictures and clips are saved in `quizzes/media`. During the game, the host panel shows a small copy of the picture or clip, and whether the clip is playing. **Play clip again** replays it at any time, and pausing the quiz pauses the clip.

## Custom quizzes
Quizzes made in the builder are `.json` files in the `quizzes` folder, and you can also write them by hand. Each folder in `quizzes` is a category. They appear on the host panel when you choose **Custom quiz**, and they work without the internet. You can play all the questions or a random handful. See `quizzes/HOW-TO-MAKE-A-QUIZ.txt` for the format.

- **Answers:** each question can have 2 to 4 answers, so true/false questions work.
- **Facts:** a question can include a fact for the host to read out after the reveal.
- **Example quizzes:** Family Quiz Night, Around the World, Flowers, Gardening and Roses (20 questions each), written for I Knew That!
- **Pictures and clips:** add `"picture": "media/photo.jpg"` or `"video": "media/clip.mp4"` (sound files work too) to a question. The path is inside the `quizzes` folder.
- **Credits:** a quiz made from someone else's questions or pictures should say who, with `"credit"` and `"creditUrl"`. The game then shows "Questions from ..." on the lobby, the start screen and during the quiz, adds it to the small print on the lobby, and puts a small "©" mark on each picture. Only publish or share quizzes you're allowed to: most quiz websites allow home use only.

## New versions
When the PC is on the internet, the game asks GitHub which version is the newest (as it starts, then twice a day). It only asks for the number and what's new: nothing about you or your quizzes is sent. If there's a newer one, the host panel says so.
- **Settings > About > New versions** shows what's new, and **Update to version ...** installs it. Nothing is ever installed without that button. It's off while a quiz is being played.
- It takes a minute or two on most connections. The game starts again by itself in the same window, and players join again. Click the audience display once for full screen and sound.
- **Your own things are kept:** your quizzes, sounds, themes, player presets, settings and results. If you've changed or deleted one of the quizzes, sounds or pictures that came with the game, it stays the way you left it.
- If the new version can't start, the old one is put back.
- **By hand:** download the new version, extract it over your game folder and start it. (This replaces any files that came with the game, even ones you've changed.)
- On the quiz stick it works the same way if the PC has a network cable to the internet. Without one, use **Settings > This unit > Install a zip file**.

## Sharing when you play
The first time the host panel is opened, it asks if the game can share when it's played. It's up to you, and the game works the same either way.
- If you say yes, it tells Vaguely Technical when the game's started and when a quiz is finished (not one that's ended early), and which version it is. The website notes which country it came from, and doesn't keep your internet address.
- It's used for writing new quizzes to come with the game, making quizzes that suit the countries people play in, and seeing which days are most popular for a quiz.
- It never sends names, scores, questions, pictures or your PIN, or anything to tell one PC from another.
- Change your mind in **Settings > About > Help make it better**.

## Troubleshooting
- **"No buzzers detected":** unplug the dongle and plug it back in. The game re-checks every 3 seconds. Wireless sets need pairing first: plug in the dongle and hold each handset's switch up until its blue light comes on.
- **Players opening the host panel:** they need the host PIN (see Host PIN), and even then only one phone or tablet controls the quiz at a time.
- **The tablet can't connect:** the tablet and PC must be on the same network. Allow Node.js through the Windows Firewall when Windows asks (tick *Private networks*).
- **Linux:** the buzzers need a udev rule. Add `SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", MODE="0666"` to `/etc/udev/rules.d/99-buzz.rules`, then replug the dongle.
- **Changing the port:** set the `PORT` environment variable (the default is 3000).

## Changing the code
Everything is in `app`, a folder for each part:

| Folder | What's in it |
|---|---|
| `app/server.js` | Starts everything and connects the parts (web pages, buzzers, phones, the host). |
| `app/game` | The game itself. `quiz.js` runs a quiz (questions, the timer, scores, the end), with `players.js`, `practice.js`, `tie-breaker.js` and `view.js` (what the screens are sent). `constants.js` has the points and timings. |
| `app/game/modes` | One file per game mode: `classic.js`, `buzz-if-you-know.js`, `fastest-finger.js`, `pass-the-bomb.js`. |
| `app/game/mini-games` | One file per mini game: `ten-seconds.js`, `reaction-race.js`, `button-mash.js`, `colour-memory.js`, and `mini-games.js` for the parts they share (rounds, results, places). |
| `app/questions` | Online questions, your quiz files (and the quiz builder's saving and uploads), and the built-in children's questions (`built-in`). |
| `app/host` | The host PIN and one host at a time (`pin.js`), the results history, player presets, new versions, and sharing when you play (`sharing.js`). |
| `app/sound-and-looks` | Sounds and music, and themes. |
| `app/buzzers` | The USB buzzer driver. |
| `app/box` | The quiz stick: Wi-Fi, updates, restart and shut down, the screen and sound. |
| `app/pages` | The pages: `host` (the host panel), `audience-display` and `phone`, each with its `index.html`, style and a script for each part (the top of each file says what it does). `fonts` has the fonts. |

- The host panel (`app/pages/host`) is plain old JavaScript (ES5) with flexbox CSS, so it runs on old tablets. Keep it that way: no arrow functions, `let`/`const`, template strings, `fetch`, `Promise`, `Map`/`Set`, CSS grid or CSS variables. Write `-webkit-` prefixes for flexbox and transforms next to the plain ones. The few newer helpers it does use (`find`, `includes`, `closest`...) are added by `old-browsers.js` for old browsers.
- The audience display (`app/pages/audience-display`) and the phone controller (`app/pages/phone`) are made for newer browsers.
- In the host panel and the audience display, each script only sets things up; `start.js` (loaded last) starts the page once every script has loaded. A script that needs to do something when the page opens (listen for a button, start a timer) puts it in its own `start...()` function at the bottom, and `start.js` calls it.

**Publishing a new version** (for whoever looks after the GitHub page): put the new number in `package.json` and `package-lock.json`, run `node app/host/updates.js list` (it makes `app/shipped.json`, the list of files that came with the game), commit and push, then publish a release whose tag is `v` and the same number, such as `v1.1.0`. The release's description is what people see under "New versions". To make the game look somewhere else for updates, change `REPO` at the top of `app/host/updates.js`.
