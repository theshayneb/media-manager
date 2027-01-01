# Changelog

## [0.0.243] - 2027-01-01

- Yoga and workouts you finish in Plex are logged by themselves: the day goes in the video's Dates, and the activity (☮️ yoga or 👟 exercise) and minutes in that day's daily note. Never twice, starting today. Videos you've logged by hand are left alone.
- The daily check-in has a Yoga step on days something was logged, with Undo and an optional rating.
- The Randomizer has Exercise, with Type, Focus, Length, Highlights and Equipment. It starts on yoga.
- New card for daily notes, `card: yoga-picks`: a short one, a gentle one and one you haven't done in ages, with Did it and Swap.

## [0.0.242] - 2026-12-30

- **Image and Artist are saved as lists**, so new notes match the ones you have. An empty one is an empty list. WideImage stays text.
- **A Link kept as a list is read like one kept as text**, so those notes are recognised. A list stays a list when its link is corrected, and your other links in it stay.
- A list with one image, artist or link counts as the same as that value written as text, so you aren't asked about it again.

## [0.0.241] - 2026-12-29

- The settings page has the same layout as Better Calendars and Better Tabs and Notes. Every setting is still there, and nothing you've set changes.
  - **This device** comes first, with "Run background tasks on this device".
  - **Connections** says what's saved for each service without opening it.
  - Each library folds open to its settings, with its properties and rarely needed settings in their own groups. Libraries set to Skip are together at the end.
  - The long Syncing list is split into Syncing, Daily check-in (with the reaction settings), Daily notes, and Plex playlist and collections.
  - Settings you rarely need are under **More** in their part of the page. Genres to keep, images and file name characters are under **Advanced**.
- Every heading folds, and each device remembers which ones you've folded. "Expand all" and "Collapse all" are at the top.

## [0.0.240] - 2026-12-29

- "Genres to leave out" is kept. It was forgotten each time the settings loaded, for every library. Type yours in once more; Romance is set again for music.

## [0.0.239] - 2026-12-28

- The daily check-in can end with Better Calendars' new evening journal check-in (how the day felt, one thing about it, one good thing), after the Swarm review, with the same row of steps at the top ("Journal"). On by default; turn it off in Syncing with "End the check-in with the journal". Needs Better Calendars 1.7.0.

## [0.0.238] - 2026-12-23

- The daily check-in's and the sync's pop-ups share one layout: a row of steps at the top (Updates, Daily notes, Just finished, Swarm; or Libraries, Changes, New notes, Daily notes), with how many are waiting in each, then one line saying what this pop-up is about, then cards, with far less help text.
- The same buttons everywhere: Later (asked again next time), Skip (never asked again), ⋯ for the rarer choices (the rest of this group, every note left, stop), and the main button (Apply 3, Add 3, Create, Next, Sync).
- A new note is one card listing its properties, each ticked and editable, with "Use a note…" in the footer.
- The Swarm review (Better Calendars 1.6.1) gets the same step bar when the check-in opens it.

## [0.0.237] - 2026-12-23

- Weeks on the Insights tab now run Sunday to Saturday.

## [0.0.236] - 2026-12-23

- Insights and Habits are one tab now. Each kind's count card shows this week's number against last week's, and each column has its "Week by week" and "This year by month" bars under its list. A strip at the top names the week measured (Monday to Sunday) and its hours of movies and TV.
- Taken out: Insights' "Back again" cards, Habits' "Where things stand", and the Habits tab itself.
- Last.fm is gone, since it no longer gives out API keys: no more Last.fm play counts beside Plex's in syncs and checks, no Last.fm song suggestions (ListenBrainz's stay), and no Last.fm settings. Songs you had turned down from Last.fm are forgotten.

## [0.0.235] - 2026-12-23

- Book ratings count again on the dashboard (Recommendations' "loved" count and suggestions, and Worth a few words). The Books library has no rating property of its own, so book notes' ratings were never read; they're now read from the property your other libraries keep your rating in, or Rating, in any case.

## [0.0.234] - 2026-12-23

- The Habits tab's heading says which week it measures, Monday to Sunday ("Habits: Dec 21 – 27, 2026").
- A book or game linked in today's daily note counts in this week (and month) from the start of the day; before, it only counted from noon.

## [0.0.233] - 2026-12-23

- Insights and Habits now also count movies and episodes that Plex's libraries say you watched but that aren't in Plex's watch history (such as ones marked as watched by hand), dated when Plex says they were last watched.
- New command "What does Plex's history say about this note?": lists every viewing of the open note's movie or show in Plex's history over the last 30 days, and whether the dashboard counts each one or why not (another Plex account, a library not in the settings or set to Skip, a bedtime show, ignored), plus what Plex says about the item itself.

## [0.0.232] - 2026-12-23

- "Just finished" (the check-in's "How was it?" step) now finds movies you marked as watched by hand in Plex, which Plex's watch history leaves out, by asking each movie library what was last watched in the past two weeks.
- It also finds a movie's note by its name ("Title" or "Title (Year)") when the note has no Plex link, as notes added from IMDb don't.
- A finished movie or show now also asks for its Notes (your overall take), like a finished game.

## [0.0.231] - 2026-12-23

- The media dashboard keeps its counts up to date: it read Plex's watch history only once, when it was opened, so a dashboard left open showed nothing watched since (Habits said 0 this week). It now reads the history again when you come back to it, when you switch tabs, and every 10 minutes while it's showing.

## [0.0.230] - 2026-12-22

- "Apply to all the rest" and "Apply to the rest of this group" now carry your locks over: a property you lock ("never for this note") on the note you answer is locked, and left unchanged, on every note those buttons cover too. Before, it was locked on that one note only and the rest were changed.

## [0.0.229] - 2026-12-19

- The Why box shows only once in create pop-ups: when the library already has a Why property, the extra box isn't added. A reason typed in "Add something new" now shows in that Why row.
- Typing [[ in the Why box, and in Related and other link list boxes of sync, check and create pop-ups, suggests your notes and puts in the link.

## [0.0.228] - 2026-12-13

- Songs' Plex playlists in their notes: every full sync adds the name of each (not smart) Plex music playlist a song is in to its note's Playlist property (offered in the pop-up, only ever adding).
- Taking a playlist's name out of a song's Playlist property takes the song out of it for good: the next full sync offers to take it out of that playlist in Plex (ticked), never adds the name back, and a Base sending that playlist (the "Plex playlist" view) leaves the song out even when the Base's filter, such as Tempo, still fits ("you took Morning Mix out of its Playlist property"). Typing the name back in brings it back.

## [0.0.227] - 2026-12-09

- A game's playtime from Steam's web service now includes time played offline, which Steam sends apart from the rest (`playtime_disconnected`) and its library counts in. Allogloom's 36 minutes online plus its offline time make the 3.9 hours the library shows.
- "What does Steam say about this game's playtime?" also lists every playtime number Steam's web service sends for the game, in minutes.

## [0.0.226] - 2026-12-09

- "What does Steam say about this game's playtime?" also lists the game's demos (from the Steam Store) and their own playtime, from Steam's web service and the Steam app on this computer: a demo has its own app ID and keeps its own time.

## [0.0.225] - 2026-12-09

- New command "What does Steam say about this game's playtime?": for the open game note, which property holds Steam's playtime (and where a Progress or playtime property gets its value instead), Steam's web service's number (or that it doesn't list the game), and the Steam app's own number on this computer, with the file it read or where it looked. Changes nothing.

## [0.0.224] - 2026-12-09

- On the desktop, a game's playtime is also read from the Steam app's own files (what its library shows). Where it differs from Steam's web service, syncs with "Ask before every change", the daily check-in and checks show both, "Steam (web)" and "Steam app (this computer)", for you to pick the right one (neither picked to start with; either may be lower than the note's). Turned down, it isn't asked again while the note and both numbers stay the same. Phones, and games the Steam app here has no time for, work as before.

## [0.0.223] - 2026-12-08

- The daily check-in (automatic or "Check in now") ends with Better Calendars' "Catch up on Swarm history" review, as a fourth step, and waits until you close it. Skipped on a device where Better Calendars isn't enabled. Switch: "End the check-in with the Swarm review" under Syncing, on by default.

## [0.0.222] - 2026-12-08

- After "Apply to the rest of this group" or "Apply to every note left", a note with a property you changed only partly on the note you answered (a value edited, some of the offered genres or tags taken away) is shown to you again instead of getting the full suggestion. Its other properties start as you answered them there.

## [0.0.221] - 2026-12-08

- "Apply to the rest of this group" and "Apply to every note left" now keep a property you turned down turned down on the notes after it. Before, they only recognised the very same kind of change, so a property that came up another way on a later note (Genre filled in on an empty note vs. corrected on another, a song's Progress from Plex vs. Plex or Last.fm) got the suggested change.

## [0.0.220] - 2026-12-08

- A song (or movie, show) with a rating in its note but none in Plex is always offered to Plex, ticked, even if Plex had a rating before and lost it (a rescan or a re-matched track). Before, a rating missing from Plex after they'd once agreed was taken as cleared on purpose and never offered.
- The daily check-in's pop-ups offer sending ratings to Plex too, not just syncs started by hand (needs "Send ratings to Plex" on).

## [0.0.219] - 2026-12-04

- When you add a book you read to a daily note's Related (in the "Add to your daily notes?" pop-up), "📖 reading" is also added at the end of that daily note's Activities. Nothing already there is changed or removed, and it isn't added again if the note already has it. The pop-up's book rows say so.
- Settings → Syncing → "Activity for a book you read" sets the activity and the property it goes in (any case; the note's own spelling is kept). Leave the activity empty to turn it off.

## [0.0.218] - 2026-12-02

- "Just finished" no longer lists a game twice for the same day. A game day found through Steam and the same day found through your daily note's Related link could come under two different keys for one note (say, when the note is also tied to a second Steam entry for the game), and each was listed. Now each game note is listed once per day, with Steam's time played, and answering it or "Not this one" covers both.

## [0.0.217] - 2026-11-29

A check-in you start yourself ("Check in now"), say on your phone while traveling, now does its own looking up. The desktop's automatic check-in is unchanged.

- Plex is reached wherever it answers: your home address first, then the addresses plex.tv knows for your server, from outside and through Plex's relay. Nothing on your server, router or plex.tv account is changed; plex.tv is only asked for the list.
- Through the relay, reading every library would take far too long, so play counts are left for the desktop. What you watched is still looked up: episodes and Related links for your daily notes, and "Just finished".
- When Plex can't be reached at all, the games you played are still asked of Steam, for Related and game days.
- Because the phone does the looking up, days follow your phone's clock: something watched or played late in the evening goes in that evening's daily note, wherever you are. Links the desktop already saved up keep the day it gave them.

## [0.0.216] - 2026-11-24

- On a phone, the reaction pop-up ("How was …?") no longer hides its boxes behind the keyboard: the box you tap ("In a few words", "Time played", Notes, your own theme) scrolls up above the keyboard, and the pop-up has room at the bottom to scroll into.

## [0.0.215] - 2026-11-24

- "Check in now" away from home no longer gets stuck after saying Plex didn't answer:
  - A settings save that never finishes (it can happen on a phone) is given up on after 30 seconds, so it can't hold up the saves after it.
  - Steam is waited for at most 20 seconds when looking for games you finished, and the whole "what you finished" look-up at most 90 seconds. If one gives up, the check-in says so and carries on.
  - The corner notice now names each step ("going on without Plex…", "saving…", "looking for what you finished…"), so if anything ever sticks, the notice shows where.

## [0.0.214] - 2026-11-24

- "Check in now" goes on when Plex can't be reached (a phone away from home): play counts and watched episodes are left for later, with a notice saying so, and the rest is still asked: links waiting for your daily notes' Related (books you read, games) and the game days to react to. Before, the whole check-in stopped.
- "Just finished" lists game days and finished games even when Plex isn't set up or doesn't answer within 20 seconds.

## [0.0.213] - 2026-11-23

- "Check this note" on a book no longer connects to Plex (or Steam) at all: a book only needs Open Library and Google Books, so it works on your phone or tablet away from home. Before, it hung on "Connecting to Plex…".
- When Plex is needed and doesn't answer within 20 seconds (away from home, or the server is off), a sync or check now stops and says so, instead of waiting for ever.

## [0.0.212] - 2026-11-21

- A game day's reaction writes the time without a space, like the rest of your notes: "2026-11-19 · 2.5h played · cozy, focused · words" (and "40min played"). Lines written by 0.0.210–0.0.211 with a space ("2.5 h played") are still read.
- As with a show's episodes, a rating you give when finishing a game goes in the note's rating, not in that line.

## [0.0.211] - 2026-11-20

- When "Just finished" asks about a game you finished (moved to a completed or abandoned Steam collection), the pop-up now also has a Notes box, for your overall take on the game, apart from the reaction for that session. It shows what the note's Notes already hold, so you can edit or add to it; it's only written when you change it, and the note's own spelling of the property ("Notes", "notes") is kept.

## [0.0.210] - 2026-11-20

- "Just finished" (the nightly check-in's "How was it?" list) now asks about each day you played a game, like a show's episodes:
  - A game day is a day its Steam playtime went up, or a day your daily note's Related links the game (so games outside Steam count too). Each game is asked about once per day.
  - It shows how long you played that day ("2.5 h played"), worked out from the Steam playtime added since the desktop last looked. If several days pass between looks, all of it goes on the last day played.
  - The reaction pop-up has an editable "Time played" box and no rating question, and the reaction line reads "2026-11-19 · 2.5 h played · feelings · words".
  - A game you finish (moved to a completed or abandoned Steam collection) on a day you played it is asked about once, with its status and that day's time, and still asks for a rating.
  - Only a reaction dated that day, or "Not this one", answers a day. Days from the last two weeks are listed.
- The setting is now "Ask about every episode and game day" (Reactions). Off, games are only asked about when finished, as before.

## [0.0.209] - 2026-11-18

- Fixed: since 0.0.207, devices could keep writing the settings file back and forth, so Obsidian Sync sent data.json over and over, about every 30 seconds. Two causes:
  - For a setting nobody had changed since 0.0.207, each device kept its own value and wrote it back, for ever. Now every device makes the same pick: the filled value over an empty one, else the larger number, else the same one in a fixed order.
  - The same settings in a different order counted as a difference. Now only a real difference is written.
- Update every device: one still on 0.0.207 or 0.0.208 can keep the back-and-forth going.

## [0.0.208] - 2026-11-18

- Fixed: 0.0.207 could wipe your Plex server, token, API keys, libraries and remembered choices. While Obsidian Sync writes the settings file, it can be empty or missing for a moment; 0.0.207 read that as the other device's settings, took its empty values over yours, and spread them to your other devices. Now:
  - An empty or missing settings file is never read as settings. This device's own copy is used and written back.
  - An empty value never replaces a filled one, unless you emptied it yourself.
  - A setting no device has changed since 0.0.207 keeps each device's own value, instead of taking the incoming one.
- New command "Restore settings from a backup…". It lists the dated backups on this device and any settings file you put in the vault, such as another device's data.json, with what each holds. The one you pick replaces the current server, keys, libraries and remembered choices on every device, keeping anything only the current settings have.
- Each device now keeps dated backup files of the settings (two weeks of them, in the plugin's backups folder): the first copy each day as Obsidian started, and the latest save. Empty settings are never backed up.

## [0.0.207] - 2026-11-18

- New setting "Run background tasks on this device" (Syncing), set separately on each device: on for computers and off for phones and tablets to begin with. Background updates, the daily check-in, the weekly automatic collections and the Revisit playlist only start on their own where it's on, so a phone or tablet back after days offline no longer finds everything due. Syncs, "Check in now" and other commands still work everywhere when you start them.
- Your devices' settings are now merged instead of overwriting each other:
  - Each device notes when it changed or removed each setting and each remembered entry (ratings Plex and a note last agreed on, ratings in the star scale, values and links you kept, locks, skipped items, notes tied with "Use an existing note", Related answers, reactions answered, and the rest).
  - When another device's copy comes in through Sync, the newest of each is kept. An entry only one copy has is never dropped because an older copy lacks it, and something you removed (say, undone under Remembered choices) stays removed.
  - Ordinary settings work the same way: the most recent change wins, wherever it was made.
  - This also happens while a sync is running (before, a copy arriving then was ignored and then saved over) and before every save.
  - Each device also keeps its own copy, so changes it made aren't lost if Sync writes over the file while Obsidian is closed.
- A Related offer you answered, yes or no, is never offered again, even when another device still had it waiting, or you took the link out of the daily note by hand.
- A daily note is no longer rewritten when there's no new episode line for it, nor when a Related link you said yes to is already there, so nothing goes out through Sync for nothing.

## [0.0.206] - 2026-11-18

- The daily check-in shows a notice in the top-right corner while it works ("Daily check-in: looking at Plex and Steam…", then your choices and daily notes), and says when it's done. If it can't reach Plex or Steam, it says so and tries again in an hour.
- Opening Obsidian on a device that hasn't caught up with Sync no longer asks again about play counts, ratings and the like that another device already updated:
  - Background updates and the daily check-in wait until Obsidian has been open for 3 minutes and no file has changed for a minute, which is when Sync has usually brought everything in. "Check in now" still runs at once.
  - A note that changes after it was looked at and before you're asked about it (Sync bringing in another device's changes) isn't asked about in that run. The next one looks at it afresh.

## [0.0.205] - 2026-11-17

- Books you read are offered for your daily notes' Related property, like shows, movies and games:
  - A book counts when the page in its note's Progress (saved by the book reader) goes up while the book is open in the reader on that device. Paging back, or opening the book without turning a page, doesn't count.
  - Pages turned less than 30 minutes apart are one sitting, and a sitting counts for the day it started: reading from 11pm to 12:03am goes in the first day's note.
  - Each device counts only its own reading. Pages read on another device and brought in by Sync aren't counted again.
  - Books wait in the same "Add to your daily notes?" pop-up, marked "Book reader", and are never added without your tick. A daily note that doesn't exist yet is never made; the book is offered once it's there (for up to a week).
  - Switch it off with "Books you read" under the daily notes settings.
- Offers waiting in that pop-up are no longer lost when another device's older copy of the settings syncs in: each device keeps its own copy and adds it back.

## [0.0.204] - 2026-11-14

- Song notes take in the "Obsidian Notes" Music Manager keeps in each music file:
  - New song notes get it as their Notes, line breaks kept.
  - Every sync, and the daily check-in, adds it to the end of an existing note's Notes, on a new line, when Notes doesn't already hold it. Nothing already in Notes is taken away or replaced, and an empty or missing tag leaves Notes alone.
  - Notes are never offered for writing back to the file.
  - The Music library gets a Notes row reading it (an empty fixed-text Notes row is turned into it).
- FLAC files are read too: their `OBSIDIAN NOTES`, `OBSIDIAN TAGS`, genre and lyrics. They're never written to.
- "What does this song's music file say?" also says what the file's Obsidian Notes hold and whether a sync would add them.

## [0.0.203] - 2026-11-14

- The dashboard finds the books and games your daily notes link in Related when the daily notes' format puts them in folders (like "YYYY/MM/YYYY-MM-DD"); before, those daily notes weren't read at all. The Related property's name now counts in any case.
- When the Books or Games list is empty, it says why: no daily notes found where the settings say they are, or nothing linked in their Related property that month.

## [0.0.202] - 2026-11-13

- A library's property rows in the settings all have the same layout: the property name in a box of the same width on every row, the source filling the middle, a slot for the tag name or fixed text (empty on rows that don't need one), then the switch and buttons lined up on the right.

## [0.0.201] - 2026-11-12

- The property dropdown in each library's settings is clearer:
  - Each option says where its value comes from, in brackets.
  - The options are in A–Z order.
  - Each library only shows the options that work for it: songs' options start "Song:", games' "Game:" and books' "Book:".
  - The options you said you don't need are hidden. A row already using one keeps it.
- A song's Genre now comes from the genre in its music file (as set in Music Manager), else from Plex's.

## [0.0.200] - 2026-11-12

- New song notes get the library's type tag (song) along with the music file's tags, even when your `tags` row reads the music file rather than adding the type tag.
- After a sync, the notice says how many songs' music files couldn't be read (for example OneDrive files kept online only), so their lyrics and tags weren't brought in. The list is in the developer console.
- "What does this song's music file say?" now also shows what a new note for the song would get, property by property, and why a genre or the type tag would be missing.

## [0.0.199] - 2026-11-11

- New "Ask about every episode" (Settings → Reactions, on): "Just finished" lists each day you watched a show, with that day's episodes, finished or not, so you can say how those episodes felt. A day stays listed until its note has a reaction dated that day, or you choose "Not this one".

## [0.0.198] - 2026-11-11

- Feelings in the "How was it?" pop-up are for this time only: none are picked to begin with, and every one can be ticked or unticked. Feelings you've had about it before are underlined. Before, those showed as picked and couldn't be changed, yet weren't added to the reaction.

## [0.0.197] - 2026-11-10

- In the Sync pop-up, Movies, TV shows and documentaries now share one list of properties, so each property sits in the same place in every one of them; one a library doesn't have is shown greyed in its place.

## [0.0.196] - 2026-11-10

- The Sync pop-up lists every library's properties in the same A–Z order ("File name" is no longer pinned first).
- New command "What does this song's music file say?": for the open song note, it shows step by step what a sync sees (the Music library's tags row, the Plex song, the file Plex gives for it, whether it can be read on this computer, its own tags and lyrics) and which tags a sync would offer, so it's clear where a song's tags stop coming in.

## [0.0.195] - 2026-11-10

- "Just finished" now includes games you move into a Steam collection that finishes them: any collection your Steam library's "Status from Steam collections" maps to completed or abandoned. Each shows its status and playtime, and "How was it?" records your rating, feelings, themes and words as for movies, dated the day the plugin first sees the game there. Games already in those collections are offered once, for a month, if their note has no reaction yet. This needs the computer with Steam on it.

## [0.0.194] - 2026-11-10

- **Sync and Check are one command.** The "Sync with Plex and Steam…" pop-up lists every library with "Also compare these properties" under it. Tick some to compare those notes with their sources during the sync; tick none for a quick sync. Your choices are remembered. Books are in it too, off unless you switch them on, and slow lookups are pointed out. "Check notes against sources…" is gone; "Check this note" and "Fix year-only dates" stay.
- **A new change pop-up.** Each note's changes come as cards, one per property, in sections: Kept up to date, Differences found, Tags, then the rest of the note, folded.
  - Every card says where its value comes from and where it's written, for example "Plex → Obsidian: Genre" or "Obsidian → mp3".
  - You pick a value by clicking it ("Obsidian" keeps yours).
  - Lyrics and summaries show both sides with the changed lines marked.
  - List values, like genres, offer each of the source's items as its own chip, so you can add just one.
  - Tags are split into "In mp3, not Obsidian" and "In Obsidian, not mp3".
  - Buttons: "Apply N changes", "Skip" and "More".
- **The daily check-in matches.** A step bar (Updates, Daily notes, Just finished) shows on each of its pop-ups. "Add to your daily notes?" and "Just finished" are restyled the same way, and "Just finished" has "Not this one".

## [0.0.193] - 2026-11-10

- Song tags from Music Manager: with a `tags` row in the Music library whose source is "Music: a tag in the file, by name" and the name `Obsidian Tags`:
  - New song notes get the mp3's tags beside their type tag (the two `tags` rows now add up instead of the second replacing the first).
  - Every sync adds tags that are in the mp3 but not in Obsidian.
  - Tags in Obsidian but not in the mp3 are offered, unticked, to be added to the mp3, as Music Manager writes them. Songs that don't have the tag yet get it, when the file has room.
  - Type tags (music, song) are never compared, and nothing is ever taken away.
- The daily check-in now also reads songs' music files, so lyrics and song tag changes come up there too.

## [0.0.192] - 2026-11-10

- Every sync now copies each song's lyrics from its music file into its note when the note's Lyrics are empty or different, and new song notes get their lyrics when they're made. Only real differences count (a word, a capital, a line break); a music file without lyrics never empties a note's.

## [0.0.191] - 2026-11-10

- Lyrics now come from each song's own music file (its lyrics tag), not the .txt file beside it, which isn't read any more.
- A check notices every change to lyrics: before, a change to capitals or line breaks alone went unnoticed. Only line endings and spaces at the ends of lines don't count.
- Lyrics are never written anywhere by the plugin now (before, edited lyrics could be written to the .txt file): change them in the music file.

## [0.0.190] - 2026-11-10

- "Check notes against sources" stops asking about the same games and books over and over:
  - When HowLongToBeat doesn't answer, or a book record has no page count, your length or page count is no longer offered to be emptied (which then got offered back next time).
  - Differences of 10% or less (at least 15 minutes, or 10 pages) aren't offered: HowLongToBeat's times and Open Library's page counts drift a little as people add to them.
  - When several games on HowLongToBeat share a name, or several books on Open Library match equally, the same one is picked every time, instead of whichever the site listed first that day.

## [0.0.189] - 2026-11-09

- Pop-ups no longer offer to convert ratings to the star scale: every note's rating is now read as 💣 ⭐⭐ ⭐⭐⭐ ⭐⭐⭐⭐ 🩷. A new switch in Settings → Syncing, "All ratings are in the star scale" (on), brings the old offers back if it's ever turned off.

## [0.0.188] - 2026-11-06

- Related links you've said no to (and things you've reacted to in "Just finished") now stay answered even when another device saves an older copy of the plugin's settings and Obsidian Sync brings it here, also after Obsidian restarts. Each device keeps its own copy of your answers and puts any that are missing back into the settings, which then carry them to your other devices.

## [0.0.187] - 2026-11-06

- The dashboard's "Just finished" no longer keeps showing things you've reacted to since it opened (in the check-in, say): it's checked again every time the dashboard redraws. Anything whose note already has a reaction from that day or later counts as answered, wherever the reaction came from.
- The "Add to your daily notes?" pop-up has a "None of these" button, which turns everything in it down for good (for those days). "Not now" and closing it still ask again later.
- Your "no" to a Related link and your answers to "Just finished" are no longer lost when Obsidian Sync brings in an older copy of the settings from another device.

## [0.0.186] - 2026-11-05

- A TV show's reaction now names the episodes you watched that day, from Plex, in place of a rating: "2026-11-04 · S02E01 – Title · entertained, happy · your words". The pop-up shows them in an "Episodes watched" box you can change (or fill in, when Plex has none), and the rating you pick there is the show's: it still goes in the note's rating, just not in the reaction line. Only for notes tagged tv_show; movies and everything else are as before.
- Insights still counts a show you've rated 🩷 among the favorites of the months you reacted to it.

## [0.0.185] - 2026-11-02

### Added
- Steam games you played are offered for your daily notes' Related property too, in the same "Add to your daily notes?" pop-up as movies and shows: a game whose playtime went up is offered for the day Steam says you last played it. The first time, only games played today are offered.

## [0.0.184] - 2026-11-02

### Removed
- The command "Send collections to Plex…": collections are sent from Bases, with the "Plex collection" view's button. The Playlist property, the pop-up after syncs and the automatic collections stay.

## [0.0.183] - 2026-11-02

### Added
- A "Plex collection" Bases view, like the "Plex playlist" one: the Base's movie and show notes with a "Send to Plex" button, which shows what goes in and comes out before sending. Name it in the view's options ("Collection name in Plex"), else the view's name is used.

### Changed
- Sending a music playlist from a Base now shows what changes before anything is sent: the songs going in (+) and coming out (−), with the whole list in order underneath.

## [0.0.182] - 2026-10-31

### Removed
- Adding songs to Spotify (from 0.0.181) is gone again: Spotify only lets Premium accounts use it. The plugin is back to what 0.0.180 was.

## [0.0.181] - 2026-10-31

### Added
- Songs suggested on the dashboard can go straight into your Spotify playlist "To Listen" (made, private, if you have none): connect Spotify once in Settings → Connections → Other sources, and each song gets an "Add to To Listen" button. If Spotify only has another version of the song (a live one, say), you're asked first. An added song comes off the list. Only your playlists can be changed.

## [0.0.180] - 2026-10-30

### Changed
- Turning down Last.fm's play count for a song (leaving its column unticked) now stops it being offered for that song, while Plex's count keeps updating the note as you listen. It's only offered again if Last.fm gains plays Plex doesn't know about. No need to lock Progress.

## [0.0.179] - 2026-10-30

### Fixed
- The "Just finished" list has the "Not now" button it talks about, which closes it and keeps everything for later.

## [0.0.178] - 2026-10-30

### Changed
- At the end of a sync, the "Send collections to Plex?" pop-up opens by itself, but only when a collection would change. A change you untick (or close the pop-up on) isn't offered after a sync again until it's different. The command "Send collections to Plex…" still shows everything.

### Fixed
- The "Add to your daily notes?" pop-up now opens after a sync, as intended; it was opening after "Check notes against sources" instead.
- Recommendations no longer suggest anything whose Status is started, completed or abandoned (or your library's own watched or started value), and do suggest things whose Status is revisit when they fit, even ones you've rated.

## [0.0.177] - 2026-10-29

### Changed
- Randomizers embedded in notes no longer show the "…: randomizer" heading and its line of explanation; the dashboard's keeps them.

## [0.0.176] - 2026-10-29

### Changed
- Movie and show notes now name their Plex collections in a "Playlist" property instead of "Collections". The name can be changed in Settings → Connections → Other sources → "Property naming collections".

## [0.0.175] - 2026-10-29

### Added
- Automatic collections can come from your Themes too: a rule like "Found family: found family" makes a Plex collection of every movie or show note with that theme (or that tag), in any case.

## [0.0.174] - 2026-10-29

### Added
- Plex collections from your notes. Name collections in a movie (or show) note's Collections property, then run "Send collections to Plex…": a pop-up shows each collection, what goes in (+) and comes out (−), and the notes left out and why; untick any you don't want, then "Send to Plex". Each collection ends up holding just the notes that name it. Smart collections are never touched.
- Automatic collections (Settings → Connections → Other sources → "Automatic collections in Plex"): one a line, "Name: tag", such as "Comfort: comfort" and "Holiday: holiday" (the two to start with). Each holds every movie or show note with that tag, and is sent to Plex again every week by itself.

## [0.0.173] - 2026-10-28

### Changed
- Notes are your lasting take; reactions are of the moment. "Worth a few words" now only asks about notes whose Notes property is empty (a reaction's few words no longer count), and "Write about it" opens the note with the cursor in its Notes property (added if the note has none).
- The reaction pop-up's "In a few words" says it's optional and for how it felt this time.

## [0.0.172] - 2026-10-28

### Changed
- The Habits tab no longer has the line of explanation under its title (Insights keeps its own, which says which month it shows).

## [0.0.171] - 2026-10-28

### Changed
- The Recommendations tab no longer has the line of explanation under its title.

## [0.0.170] - 2026-10-28

### Changed
- The Recommendations counts ("461 loved") say how many of them are 🩷 and how many ⭐⭐⭐⭐, since "loved" counts both.

## [0.0.169] - 2026-10-28

### Changed
- Recommendations show at most three by the same author (or director, artist, studio) in a card while there's anything else to suggest; more of theirs only fill the list when nothing else is left.
- Each song in the Songs card says why it's there, like the other cards: the songs of yours it's like, or that listeners with taste like yours play it.

## [0.0.168] - 2026-10-28

### Changed
- In the Songs card, a song's name opens it on Spotify (and takes it off the list, as the button did); the "Listen on Spotify" button is gone, so the card looks like the others.

## [0.0.167] - 2026-10-28

### Changed
- Song names in the Songs card are in your accent colour, like the titles in the other recommendation cards.

## [0.0.166] - 2026-10-28

### Changed
- The dashboard's Recommendations show one "Songs" card instead of "From Last.fm" and "From ListenBrainz": ten songs at a time from both, mixed together, each with "Listen on Spotify" and "Not interested". Books is back at the end of the top row.
- Opening a song on Spotify takes it off the list too (it isn't suggested again), as you're listening to it or saving it there.
- The Revisit card sits under the Songs card and shows the songs the playlist would hold first ("Show what it would hold", "Mix again"); "Make it in Plex" sends exactly those.

## [0.0.165] - 2026-10-28

### Fixed
- Last.fm play counts no longer add different versions of a song together. "Fantasy" and "Fantasy [Remix]", or "Speak Easy" and "Speak Easy [Acoustic]", each get their own count. Listings of the same recording ("Remastered 2011", "Album Version") are still added together.
- Notes that already got the combined count: a check (or a sync) offers the right, lower count for songs you have more than one version of, unticked, so you can tick the ones to fix.

## [0.0.164] - 2026-10-28

### Added
- Music recommendations from ListenBrainz: add your ListenBrainz username (Settings → Connections → Other sources) and the dashboard's Recommendations show the songs it recommends for you, from listeners with taste like yours, leaving out songs you have. No key needed.
- A "Revisit" playlist in Plex: up to 50 songs you haven't played in six months that sound like your ⭐⭐⭐⭐ and 🩷 songs (Plex's sonic analysis, which needs Plex Pass). It's made again every week, or any time with the dashboard's Revisit card or the command "Make the "Revisit" playlist in Plex". Switch the weekly remake off in Settings → Connections → Other sources.
- "Listen on Spotify" beside every suggested song, opening Spotify's search for it, so you can add it to a playlist there to decide later.

### Changed
- "From Last.fm" now starts from your whole library, not just your ⭐⭐⭐⭐ and 🩷 songs: 50 songs drawn at random, loved and much-played ones more often. Songs that are like several of yours come first.

## [0.0.163] - 2026-10-28

### Added
- A daily check-in (Settings → Syncing → "Daily check-in", 19:00 to start with). Background updates keep running on your schedule but no longer ask you anything; everything waiting for your yes is asked once a day, from that time on, one pop-up after another:
  1. changes to approve (play counts, Steam playtimes, ratings, statuses);
  2. shows and movies to add to your daily notes' Related;
  3. what you finished, to say how it was (a pop-up now, instead of a small notice).
- The command "Check in now (everything waiting for your yes)" asks it all straight away.
- Leave the time empty to be asked at every background update, as before. Syncs and checks you start yourself still ask straight away.

## [0.0.162] - 2026-10-26

### Fixed
- Book notes are renamed to "Title by Author (Year)" in more cases:
  - Syncs now rename book notes too (before, no sync looked at the Books library at all), from what each note says: its name, its author and its date. Nothing is looked up online for this. It's offered in the pop-up like any other rename, when "Rename existing notes" is on.
  - "Check notes against sources" with File name ticked now also renames books it can't find on Open Library or Google Books, from what the note says.
  - A Books library whose file name format didn't include the author is moved to "{{title}} by {{author}} ({{year}})", once, and File name is ticked for Books in the check.
  - A name like "Stand by Me" whose "by" part isn't the author is kept whole as the title.

## [0.0.161] - 2026-10-25

### Changed
- When a background update finds shows or movies you watched that could go in your daily notes' Related, the "Add to your daily notes?" pop-up now opens by itself in the middle of the screen, instead of a small notice in the corner. It's wider, and a click beside it no longer closes it: only its buttons do (or Escape, after which it asks again at the next update). "Not now" leaves it until you restart Obsidian. If another pop-up is open at the time, it waits for the next update.

## [0.0.160] - 2026-10-23

### Changed
- Change pop-ups: when more than one source has a value for a property (a song's play count from Plex and from Last.fm), it's one row with a column for each source, Plex first, each with its own tick box (ticking one unticks the other), instead of separate lines with a small "From: Last.fm" under them. A source whose value isn't offered (the same as the note's, or lower) is still shown in its column, for comparison.
- "Existing" is now "Current".
- The table's text is a little smaller, so more fits on the screen; property names are always bold; unticked values are muted but no longer shrunk.

## [0.0.159] - 2026-10-23

### Changed
- Shows and movies Plex says you watched are no longer added to your daily notes' Related property on their own. They wait for you in an "Add to your daily notes?" pop-up, all ticked: what you leave ticked is added, what you untick isn't offered again, and "Not now" keeps them for later.
- After a sync or "Add watched episodes to daily notes" the pop-up opens straight away; after a background update a notice says something is waiting (click it to check). The new command "Add what you watched to daily notes…" opens it any time.
- Episode lines under your journaling line are still added as before.

## [0.0.158] - 2026-10-18

- Checking notes against sources no longer offers to replace an Image or WideImage you set yourself: anything in [[double brackets]] (or ![[embedded]]), a file in your vault, is left alone and not shown in the pop-up at all. Before, it was offered unticked.

## [0.0.157] - 2026-10-18

- Settings → Syncing → "Update in the background": the choices are now Every 2 hours, Every 6 hours, Every 12 hours and Once a day ("Every hour" is gone). If it was set to every hour, it's now every 2 hours.

## [0.0.156] - 2026-10-18

- Dashboard cards can now go in any note, such as your Books or Movies dashboards. On the media dashboard, cards you can embed have a small </> button at the top right; click it and paste into a note. It copies a short code block like:

  ```
  ```media-manager
  card: randomizer
  kind: book
  ```
  ```

  The cards: **randomizer** (for one kind: movie, tv, documentary, book or game; its choices are shared with the dashboard's), **worth-a-few-words**, **this-month** (that kind's Insights count and list for the current month) and **habits** (that kind's week-by-week chart). `kind` can be movie, tv, documentary, book, game or song (plurals and "TV shows" work too). The cards update when your notes change.

## [0.0.155] - 2026-10-18

- Media dashboard, Habits: fixed the tab stopping partway through drawing. The first chart broke at its "This week" bar, so everything after it (TV shows, Books, Games and Songs, the month-by-month charts, the hours and "Where things stand") was never shown.

## [0.0.154] - 2026-10-18

- Media dashboard, Habits: the bar charts keep their size in a wide pane instead of growing to fill it (with huge bars and labels running off the edge).

## [0.0.153] - 2026-10-18

- Media dashboard: the tabs are now Insights, Habits, Recommendations, Randomizers.
- Habits has a column for each kind, in the same order as Insights (Movies, TV shows, Books, Games, Songs): this week's number next to last week's, a bar chart of the week before, last week and this week, and a bar chart of this year month by month. Movies count viewings, TV shows episodes, Books and Games the days your daily notes link them, Songs plays. Hover over a bar for its number. The hours of movies and TV this week and "Where things stand" are still below.

## [0.0.152] - 2026-10-18

- Titles are now sorted the way a library sorts them, leaving out a leading "The", "A" or "An" (so "The Matrix" goes with the M's), with numbers in order ("Part 2" before "Part 10"). This applies wherever the plugin sorts by title: the dashboard's lists (Favorites, Back again, books and games, ties in Movies, TV shows and Most played, the Randomizer), recommendations, Last.fm suggestions, Settings → Remembered choices, the list of notes that match nothing, and the order of the approval pop-ups within each group.

## [0.0.151] - 2026-10-18

- Media dashboard: a new Randomizer tab. Pick Movies, TV shows, Documentaries, Books or Games, then narrow it down by Genre, Status, Length and Tag (say, a comedy under two hours, still pending, tagged holiday). It lists every note that fits, and "Pick one for me" chooses one at random ("Pick another" never repeats the last). The dropdowns offer what your notes actually have, most common first, so a new genre or tag shows up by itself. Length is minutes for movies and documentaries, episode length for shows, pages for books and hours for games; notes with no length are counted separately, not hidden. Your choices are remembered for each kind.

## [0.0.150] - 2026-10-17

- What you watch in a Plex library set to "Skip" in Settings → Libraries (such as Yoga & Exercise) is no longer counted anywhere: not on the dashboard (Insights, Habits, Just finished), not in daily notes' episode lines or Related links.

## [0.0.149] - 2026-10-17

- New book notes are named "Title by Author (Year)", such as "In the Valley of the Sun by Andy Davidson (2017)". If your Books library's file name format was still the old "Title (Year)", it's changed to the new one; a format you set yourself is left alone.
- Checking books can now rename them to that format too: tick "File name" for Books in "Check notes against sources…" ("Check this note" includes it). The new name keeps the title as your note has it (so its capitals stay), with the note's author and the book's year.
- What the plugin remembers about a book note (links and values you kept, skips, rating reviews, the dashboard's set-asides) now follows the note when it's renamed.

## [0.0.148] - 2026-10-17

- Checking books: a year in brackets at the end of a book note's name, as in "In the Valley of the Sun (2017)", is no longer searched for as part of the title, so Open Library finds the book.

## [0.0.147] - 2026-10-17

- Checking books: a book note linked to Google Books is now looked for on Open Library first (the same title by the same author). When Open Library has it, its details are used and its link is offered in place of the Google Books one, so Google Books' daily allowance isn't needed for it.
- When Open Library's title-and-author search finds nothing, a plain search for the title and author is tried too (Open Library's author search misses some spellings, such as "A. Davidson" for "Andy Davidson"), then the title alone, before falling back to Google Books.
- If it still has to fall back and Google Books refuses, the message says exactly what Open Library was asked for, so a title or author written differently can be fixed in the note.

## [0.0.146] - 2026-10-17

- "Check this note" now reads only the library the note is in. For a book, that means no Plex or Steam listing at all, so it goes straight to the one book.
- Google Books: when it says the day's allowance is used up, the message now also says how many times Media Manager has asked it since Obsidian started. Adding or changing your Google Books key in the settings takes effect straight away, instead of waiting out the hour that a refusal for the old key (or no key) holds requests back.

## [0.0.145] - 2026-10-17

- Media dashboard, Insights: "Most played" now counts songs under the song's own artist rather than the album artist, and names songs that way too. Plex's watch history only gives the album artist, so the dashboard asks Plex for each played track's artist (the first time it opens, then remembered while Obsidian runs).

## [0.0.144] - 2026-10-17

- Media dashboard, "Back again": entries no longer say why they're there, just the title and the "Not a rewatch" (or reread, replay) button.

## [0.0.143] - 2026-10-16

- Media dashboard, Insights: an empty "Back again" card now shows just its title, with no "nothing then" text.

## [0.0.142] - 2026-10-16

- Media dashboard, Insights: "Back again" is now a card of its own at the bottom of the Movies, TV shows, Books and Games columns, each listing only its own kind, with "Not a rewatch", "Not a reread" or "Not a replay".

## [0.0.141] - 2026-10-16

- Media dashboard, Insights: reacting to something no longer puts it in that month's Books or Games list. Those lists only show what your daily notes link (the days you read or played it), so going through "Worth a few words" from memory doesn't look like reading them today. Reactions still count under Reactions, Favorites and How it felt.

## [0.0.140] - 2026-10-16

- Media dashboard: every button on the cards now looks the same, at the size "How was it?" had ("Write about it" is no longer coloured), and "Worth a few words" shows its title at the same size as every other title on the cards.

## [0.0.139] - 2026-10-16

- Media dashboard, Insights: "Back again" is now at the bottom of the Reactions column, under "Just finished".

## [0.0.138] - 2026-10-16

- Media dashboard, "Back again": each entry has a "Not a rewatch" button that takes it off the list for good. Plex's history sometimes has a second viewing you never made (such as an earlier entry for a movie you've only seen once). A real rewatch later on still shows.

## [0.0.137] - 2026-10-16

- Media dashboard: a movie Plex logged more than once in one sitting (such as a late film whose entries fall on both sides of midnight, or of the first of the month) now counts as one viewing, on the day you started it, so it's no longer called rewatched.
- "Back again" now says why each movie is there: watched more than once then, the earlier day Plex has it, the daily note that linked it before, or an earlier reaction.

## [0.0.136] - 2026-10-16

- Media dashboard, Insights: "Just finished" is now at the bottom of the Reactions column.
- "Back again" no longer lists a show, book or game you never stopped. It now needs a break: your daily notes linked it more than three months before, and nothing (no daily-note link, and for a show no episode in Plex) in the three months just before you picked it up again. A game played every weekend stays off it; Over the Garden Wall after years away still shows.

## [0.0.135] - 2026-10-17

- Note links while you type: in "Why do you want it?" (Add a movie, show, game or book, and a sync's new-note pop-up) and in the reaction pop-up's "In a few words", typing "[[" and a few letters lists your notes (those starting with what you typed first), and picking one puts in the link, such as [[Mom]]. Enter picks a note while the list is open, rather than saving.

## [0.0.134] - 2026-10-17

- The dashboard redraws once a note you reacted to (or changed) has been saved, so "Worth a few words" moves on as soon as you've written a few words about something. A reaction with only a rating or feelings, and no words, still leaves it there.

## [0.0.133] - 2026-10-17

- Reaction pop-up: the tags that only say what something is (movie, tv_show, documentary, music or song, book, video_game, and each library's own tag) aren't shown among the tags any more. They stay in the note as they are.

## [0.0.132] - 2026-10-17

- Syncs ask "why" too: when a sync is about to make a new note (with "Ask before changes" on), the pop-up has a Why line to type your reason in, as "Add a movie, show, game or book" does. Leave it empty to skip it; whatever you type goes in the new note's Why property.

## [0.0.131] - 2026-10-17

- Insights: the columns go Reactions, Movies, TV shows, Books, Games, Songs; the count cards at the top are all the same height; and Worth a few words has smaller buttons on one line: "Write about it", "Next" and "Ignore" (never show it again).

## [0.0.130] - 2026-10-17

- The Worth a review tab is folded into Insights: each kind's "Worth a few words" (something you rated 🩷 or 💣 but never wrote about) sits under its count and list (documentaries under Movies), and "Just finished" is at the bottom beside "Back again". The dashboard now has three tabs: Insights, Recommendations and Habits.
- Most played: a purple line between your top artists and your top songs.

## [0.0.129] - 2026-10-17

- Insights is laid out in columns: each count (Movies, TV, Songs, Books, Games, Reactions) has its own list under it, with Favorites and How it felt under Reactions, and Back again on its own at the bottom.

## [0.0.128] - 2026-10-17

- Insights: the Movies card lists the newest first.

## [0.0.127] - 2026-10-17

- Worth a review: the kinds of media (a movie, a TV show, a song, a book, a game) are back in one "Worth a few words" card beside "Just finished", one section each, still with their own buttons.

## [0.0.126] - 2026-10-16

- Bedtime shows (Settings, under the daily notes settings): episodes of the shows you list (to begin with Dilbert, Mission Hill and Futurama) watched between the times you set (to begin with 10pm and 7am) aren't counted anywhere: not in daily notes or their Related links, not in the dashboard's Insights and Habits, and not in what you just finished. Watched at any other time, they count as usual. Change the shows and the times whenever you like.

## [0.0.125] - 2026-10-16

- Media dashboard:
  - Anything you told syncs and checks to skip or ignore is left out of the dashboard too (Insights, Worth a review, Habits and Recommendations).
  - "Favorites", spelled the American way.
  - Movies show the days you watched them. A movie Plex logged twice on the same day counts once, and isn't called a rewatch.
  - "Rewatched" is now "Back again": besides movies, it finds shows, books and games your daily notes linked at least three months before (Over the Garden Wall in 2020 and 2024, say), so carrying on with a show from last month doesn't count.
  - Worth a review shows one card for each kind of media (a movie, a TV show, a song, a book, a game), each with its own "Another one".
- Reaction pop-up: the rating, feelings, themes and tags a note already has are shown in the same purple as the ones you pick. "holiday" is added to the tags to choose from.

## [0.0.124] - 2026-10-16

- The media dashboard reads the days you read and played from your daily notes: every book and game linked in a daily note's Related property counts for that day. Insights lists your books and games with how many days you spent on each (and your reaction's rating), and Habits shows days reading and days playing this week next to last week.

## [0.0.123] - 2026-10-16

- The recommendations page is now a media dashboard with four tabs ("Open media dashboard"):
  - Insights: a month or a year (‹ › to move between them) of what you watched, listened to, read and played: movies, TV episodes and shows, song plays and your most played artists and songs (from Plex's history), books and games you reacted to, your 🩷 favourites, the feelings that came up most, and rewatches.
  - Recommendations: as before.
  - Worth a review: what you just finished, to react to, and one thing at a time you rated 🩷 or 💣 but never wrote about ("Write about it", "Another one", or "Not this one" to never show it again).
  - Habits: this week so far next to last week (hours of movies and TV, movies, episodes, songs played), and how many notes have each status. Just the numbers.
- "Add a movie, show, game or book" asks "Why do you want it?" (optional). The answer goes in the note's Why property, and the reaction pop-up and Worth a review remind you of it, so you can see whether it lived up to it.

## [0.0.122] - 2026-10-16

- Reactions: the pop-up's themes come from a list of your own in Settings → Reactions ("Themes to choose from"), starting with the twelve in your templates, so every one is offered even before any note has it. A box after them adds a theme of your own just for that note (press Enter); it goes in the note's Themes like the others.

## [0.0.121] - 2026-10-16

- Reactions: say how you felt about something in a few taps. "React to this note…" works on any note (books, games, songs, rewatches); "React to what you just finished…" lists the movies and shows (once every episode is watched) you finished in the last two weeks. After the background update, a notice tells you when something is waiting; click it to answer.
  - The pop-up offers a rating (💣 ⭐⭐ ⭐⭐⭐ ⭐⭐⭐⭐ 🩷), your feelings, the themes you already use in your notes, your own tags (insightful, inspirational, comfort, funny…) and a few words of your own. Everything is optional.
  - Each answer adds one line to the note's Reactions property ("2026-10-16 · 🩷 · moved, happy · cried at the end"), and adds the feelings to Feelings, the themes to Themes and the tags to tags. Nothing already in the note is removed; a rating you pick becomes the note's rating.
  - Settings → Reactions: the feelings and tags to choose from (taking one out only stops it being offered), the property names, and whether to point out what you finish. "Not now" keeps something in the list; "Don't ask about this" removes it.

## [0.0.120] - 2026-10-15

- A song's play count in a note is never offered a lower number any more: syncs and checks only suggest Plex's or Last.fm's count when it's higher than the note's. (Before, only the plain Plex update held back; the Plex/Last.fm choice and checks still offered lower counts.)

## [0.0.119] - 2026-10-15

- The pop-ups say where each new value comes from ("From: Plex", "From: Last.fm", "From: This note"…) and where it will be written ("Writes to: This note", "Writes to: Plex", "Writes to: Music file"). The two play count lines are now both called "Progress", the property they write, one from Plex and one from Last.fm, and the pop-up says when a property has values from more than one source to choose from. The same goes for ratings: your rating for the note, for Plex and for the music file each say where they go.

## [0.0.118] - 2026-10-15

- Songs' play counts from Plex now go in the Progress property (added to your music library's properties). A song's count is never lowered, so one you took from Last.fm stays.
- With your Last.fm username (Settings → Other sources, beside the Last.fm key), syncs (with "Ask before changes" on) and "Check notes against sources" compare each song's play count on Plex and on Last.fm. When they differ, the pop-up shows "Progress (Plex)" and "Progress (Last.fm)" for you to pick; the one the note already has isn't offered again, and leaving both unticked keeps the note as it is until the counts change.

## [0.0.117] - 2026-10-15

- Daily notes: every movie and show you watched that day is also linked in the daily note's "Related" property, added to what's already there (nothing is removed). It comes with the watched episodes (Settings → Daily notes); the property is a setting ("Link in a property"), and leaving it empty turns this off. Skipped and ignored ones are left out.
- "Add a movie, show, game or book" starts on Book, and shows each result's ratings: IMDb, Rotten Tomatoes and Metacritic for movies and shows (from OMDb), Steam's player reviews and Metacritic for Steam games, HowLongToBeat's score for other games, and Open Library's and Google Books' star ratings for books.
- Book checks are much faster: several books are looked up at once, each book's Open Library requests are sent together, and Open Library's answers are kept until Obsidian closes, so checking again doesn't ask again. If Open Library says it's busy, the plugin waits and slows down instead of failing.

## [0.0.116] - 2026-10-13

- Episode lines in daily notes always start with "> >" now ("> >- ▶️ [[Show]]: S01E05 – Title"), instead of copying the quote markers of the lines around them, which gave one ">" too few. It's a setting ("Quote markers", under Daily notes) if you ever need something else. Episode lines already right under the journaling line are given the same markers the next time episodes are added to that day.

## [0.0.115] - 2026-10-13

- Changes you make to a song note's Tempo (or any property read from one of your own tags in the music file) and Lyrics can now be written back to the music file and its lyrics file. When the note and the file differ, "Check notes against sources" (for the properties you choose) and syncs (with "Ask before changes" on) offer lines like "Tempo in the music file" and "Lyrics in the lyrics file", unticked; nothing is written unless you tick them.
  - Only a tag the music file already has is changed, inside the same file: the file keeps its name and size, and the audio and everything else in it are left alone. A file with no room left in its tag is skipped and listed.
  - The lyrics file is changed in place too, keeping its text encoding and line endings. A lyrics file is never made for a song that has none.
  - If the file changed since the plugin read it, nothing is written and you're told.
  - A line you leave unticked isn't offered again while the note and the file stay as they are.
  - Desktop only. Plex sees the change after it next refreshes the track.

## [0.0.114] - 2026-10-12

- Episode lines in daily notes now take their quote markers from the empty line under the journaling line ("> >- ▶️ [[Show]]: S01E05 – Title"), not from the journaling line itself, which gave them one ">" too many. Lines already written there with the extra ">" are corrected the next time episodes are added to that day.

## [0.0.113] - 2026-10-12

- Watched episodes of shows you've set to skip every time (in Settings → Remembered choices) are no longer added to daily notes, nor are shows whose note you've set to always ignore.

## [0.0.112] - 2026-10-12

- The command "Add watched episodes to daily notes" now looks through the whole last week again, so episodes you deleted from a daily note (say, to rewrite them in the new format) are added back. Syncs and the background update still only add what you've watched since last time, so a line you delete on purpose isn't put back by them.

## [0.0.111] - 2026-10-12

- Watched episodes in daily notes are written without italics: "> >- ▶️ [[Show]]: S02E05 – Title" (a second episode that day: "…, S02E06 – Title"). Lines written before in italics aren't changed, and their episodes aren't added again.

## [0.0.110] - 2026-10-12

- Watched episodes in daily notes (Settings → Syncing, off until switched on): after each sync, with the background update, and with the new command "Add watched episodes to daily notes", the TV episodes you watched in Plex are added to that day's daily note under your "[!writing] Journaling" line (and the empty line below it), as "> >- ▶️ [[Show]]: *S02E05 – Title*". One line per show per day: a second episode that day is added to the end of its line ("…, *S02E06 – Shoes*"). Nothing in the note is changed or removed, nothing is added twice, and a daily note that doesn't exist isn't created (its day is tried again later, for up to a week). The line to look for and the daily notes' folder and date format can be changed; empty uses Obsidian's daily notes settings. Only the Plex server owner's viewing counts.

## [0.0.109] - 2026-10-12

- Recommendations: the Music card (suggestions from your own library) is gone, since you rate every song and it never had anything to suggest. The Last.fm card takes its place, renamed "From Last.fm".

## [0.0.108] - 2026-10-12

- "Sync with Plex and Steam…" (the command and the ribbon button) now asks which libraries to sync, remembered for next time, with All and None buttons: sync only Movies after adding a film, and the other libraries aren't read at all. A new command, "Sync every library with Plex and Steam", syncs everything without asking (for a hotkey). A folder shared with a library left out isn't searched for notes that match nothing.

## [0.0.107] - 2026-10-11

- Locks (and every other remembered choice) no longer get lost to another device: the plugin reads its settings again when Obsidian Sync changes them, and before each background update of play counts, ratings and statuses. Before, Obsidian on another device (a phone, another computer) kept its older copy of the settings and saved it over the newer one on its next background update, so a lock made here vanished after the next restart.

## [0.0.106] - 2026-10-11

- A started game is never set back to "planned" by its Right Now collection: that pair is now "until started", only counting for a game with no playtime whose status is empty, not played (pending) or planned. A game you've played that's still in Right Now keeps its status (or gets its played status). Your saved pairs are updated; in the settings it shows as "Right Now: planned (until started)", and "(until started)" can be added to any other line.

## [0.0.105] - 2026-10-11

- Book checks use far fewer Google Books requests: Google Books is only asked for summaries and exact dates when Summary or Date is among the properties checked, and its answers are reused while Obsidian runs. Before, every book in a check used up some of the key's daily allowance whatever was checked.
- When Google Books refuses, the reason is Google's own: a used-up daily allowance (it resets at midnight Pacific time) is said as such, and no more requests are made for an hour; per-minute limits are waited out longer (up to about 20 seconds). The settings' Test button shows the same.

## [0.0.104] - 2026-10-11

- Book checks read a "Title by Author" file name as title and author even when the note has no author property (before, the whole name was searched for as the title, so nothing was found), and try the whole name if that finds nothing (for titles like "Stand by Me").
- When Google Books is busy or limiting requests, the book is listed as failed, with the reason, instead of "matches nothing". The check's summary now shows why up to three notes failed.
- A Google Books link of any form (including books/about/….html?id=…) counts as the note's link, so pasting one into a book note's Link makes checks use that book.

## [0.0.103] - 2026-10-11

- Steam collections can set a game's status: a game in "revisit", "pending", "abandoned" or "completed" gets that status, and one in "Right Now" gets "planned" (the first that applies wins, over the played or not played status). A sync asks before changing a note's status this way, even backwards; one you leave unticked isn't offered again until the collection changes. Checks offer it ticked. The pairs are editable in the Steam library's settings ("Status from Steam collections", one "collection: status" per line). Desktop only, like collections.
- Books Open Library doesn't have are looked up on Google Books: checks fall back to it (same title by the same author only) and offer its Google Books page as the note's link, which later checks use; "Add a movie, show, game or book" lists Google Books results after Open Library's.

## [0.0.102] - 2026-10-11

- Recommendations: the Last.fm card ("Songs you don't have, from Last.fm") now only suggests songs you don't have, by any artist, that are like your 🩷 and ⭐⭐⭐⭐ songs. It no longer suggests artists or songs you already have. It asks about up to 40 loved songs (was 30), 50 similar songs each, and shows the best 15.

## [0.0.101] - 2026-10-11

- Recommendations: the "Music from Last.fm" card now sits right below the Music card, with its three lists (songs you have, songs you don't have, artists you don't have) one above the other.

## [0.0.100] - 2026-10-11

- Recommendations: a "Music from Last.fm" card. With a Last.fm API key (Settings → Connections → Other sources, with a Test button), the page asks Last.fm what's like up to 30 of your 🩷 and ⭐⭐⭐⭐ songs (🩷 first, a different mix on each refresh) and their artists, and lists songs you have but haven't rated yet, songs you don't have and artists you have nothing by, each with the loved songs it came from. Songs and artists you don't have link to their Last.fm page and can be marked "Not interested" (listed under Remembered choices → Not interested → Last.fm). Last.fm's answers are kept for a day while Obsidian runs.

## [0.0.99] - 2026-10-11

- Settings → Remembered choices: each kind of choice (notes you chose for items, skipped every time, notes that match nothing, kept as they were, never changed, not interested) is its own collapsible section with a count, its entries under their kind of media (Movies, TV shows, Documentaries, Music, Games, Books) in alphabetical order. Kept values and links are now listed one by one (note, property, what was kept over what), each to forget, as are "Not interested" notes.
- "Check notes against sources…" now lists each library with its own switch and its own properties (alphabetical, file name first), opened with the arrow or its name, with "Tick all" and "Untick all". Each library's choice is remembered separately, so, say, Books can check only Date while Movies checks everything.

## [0.0.98] - 2026-10-11

- When HowLongToBeat has no main story time for a game, its main story plus extras time (in minutes) is used instead, for Duration and Main Story.

## [0.0.97] - 2026-10-11

- HowLongToBeat lookups also try a game's name without its subtitle or edition when the full name finds nothing, so a game Steam has renamed ("Slay the Princess — The Pristine Cut", "Hades: Definitive Edition", "Disco Elysium - The Final Cut") still gets its times. Still only exact name matches.

## [0.0.96] - 2026-10-11

- "Check notes against sources" now offers to empty a length (Duration, Main Story, page count) that the source has nothing for, such as a game HowLongToBeat doesn't know, instead of silently leaving it. It starts unticked: tick it to empty the property (or type minutes in yourself); left unticked, it isn't offered again.

## [0.0.95] - 2026-10-11

- A game's Duration (any "Duration in minutes", "as text" or "as a clock" property in the Steam library) is now its HowLongToBeat main story time, since Steam has no length. "Check notes against sources" with Duration ticked offers it in minutes for game notes that hold hours or nothing.

## [0.0.94] - 2026-10-11

- Fixed: locks ("Never change this in this note") were only remembered until Obsidian closed, so locked properties came back in later checks. A lock is now saved the moment the pop-up is answered, and also when the pop-up is closed with its ×.

## [0.0.93] - 2026-10-11

- Sending a Base to an existing Plex playlist replaces its songs: the playlist is emptied in one go first (anything left is removed one by one), then filled with the Base's songs in order. Afterwards the plugin checks Plex holds exactly those songs, and says so if it doesn't.
- A playlist in Plex counts as the same one whatever its capitals or stray spaces ("Road Trip " is "Road trip").

## [0.0.92] - 2026-10-11

- Checking books now works like the rest: every book is looked up first ("Checking books: n of N…"), then the pop-ups come grouped by what changes (fewest changes first), with "Apply to the rest of this group".

## [0.0.91] - 2026-10-10

- A sync or check still running when the plugin is reloaded or updated now stops, so it can't keep going alongside the reloaded plugin's (which is how a book pop-up could appear while another check was still going through games).
- The progress message no longer shows the last item looked at while the pop-ups are open: it says "Your choices: n of N (library)…", or for books "Checking books: n of N (title), your choice…".

## [0.0.90] - 2026-10-10

- A date a check offers from another year now starts ticked, like other differences (books included), instead of unticked when the source only knows the year. A year-only source date still never replaces a full date from the same year.
- The progress message in the corner comes back if it was closed, and the books part of a check shows "Checking books: n of N (title)…".

## [0.0.89] - 2026-10-10

- A value you chose to keep in a pop-up is now remembered together with the offer you turned down, so if the source later offers something different (a corrected book date, say), it's offered again.
- Book dates kept while the lookup still gave wrong years are forgotten once, so "Check notes against sources" offers the corrected dates.

## [0.0.88] - 2026-10-10

- "Check notes against sources…" lets you choose which libraries to check (say, only Music, or only Books), above the properties. Libraries left out aren't even read from Plex or Steam, so a check of one library is quicker. Your choice is remembered.

## [0.0.87] - 2026-10-10

- "Never for this note": each line of a change pop-up has a lock. Press it and that property (say, Genre) is left as it is in that note, and never offered for it again, while everything else (like its rating) is still offered as usual. Locks follow the note when it's renamed; see and forget them in Settings → Remembered choices → Never changed.

## [0.0.86] - 2026-10-10

- Plex playlists: a song left out as a duplicate now says which note above it is the same song in Plex, and which song that is.

## [0.0.85] - 2026-10-10

- Plex playlists from a Base: a song note whose Link is to its album's page now goes in as the song on that album named like the note ("Uptown Funk by Mark Ronson" → Uptown Funk), instead of being left out.
- A note tied with "Tie this note to a Plex item…" uses that song, whatever its Link says.

## [0.0.84] - 2026-10-10

- The create and change pop-ups suggest values as you type, like Obsidian's own properties: a list's "Add…" box (genres, tags…) offers the items that property already has in your vault's notes, and a short text value (like Status) gets a one-line box offering that property's values. Pick one with the mouse or the arrow keys and Enter.

## [0.0.83] - 2026-10-10

- Removed the "Check one property: …" commands. "Check notes against sources…" still lets you pick any one property to check.

## [0.0.82] - 2026-10-10

- New command "Tie this note to a Plex item…": paste the item's Plex link (for a song, its album's page, then pick the song) and syncs and checks treat the open note as that item's, whatever its name. Undo it in Settings → Remembered choices.

## [0.0.81] - 2026-10-10

- Song notes match under any of the song's artists, featured ones too: "Uptown Funk by Bruno Mars" matches Mark Ronson's "Uptown Funk" with Bruno Mars.
- Song note names with several artists are read in your music library's own file name format ("Title by Artist" too), not only "Artist - Title".
- A note whose Plex link points to something Plex doesn't list as an item (an album page, or a track Plex re-added under a new number) is matched by its name again instead of matching nothing.

## [0.0.80] - 2026-10-10

- Song lyrics (desktop only): choose "Music: lyrics from the text file beside it" as a property's source, and each song gets the lyrics from the text file named like its music file, in the same folder ("Song.mp3" → "Song.txt", or "Song.lrc"), exactly as written there, line breaks and blank lines included. Like other properties, they go in new notes, are filled in where empty, and are compared by "Check one property". The files are never changed.

## [0.0.79] - 2026-10-10

- Song properties can come from the tags in the music files themselves (desktop only): choose "Music: a tag in the file, by name" as a property's source and type the tag's name, such as songs-db_tempo, TXXX/Mood, TBPM or Tempo. The file is the one Plex has for the track, and only its tags at the start are read; the files are never changed. These properties work like any other: in new notes, filled in where empty, and compared by "Check one property". Background updates don't read the files.

## [0.0.78] - 2026-10-09

- Steam games counted from your notes' links (ones Steam's list leaves out) no longer slow down every sync: they aren't looked up on the Steam Store each time, only when a check or fill-in needs their details. They're named as their note is, so they're never renamed for it.

## [0.0.77] - 2026-10-09

- Free Steam games you haven't played yet: Steam leaves them out of the games list it gives, so they matched nothing. A note linked to a Steam game (its Link is the Steam Store page) now counts that game as yours anyway, with its name and details from the Steam Store, so syncs, checks and recommendations know it and it's no longer listed as matching nothing. Its playtime from Steam is none, which never lowers the note's.

## [0.0.76] - 2026-10-09

- A game's playtime never goes down: when the note's playtime is longer than Steam's, syncs and checks leave it as it is instead of offering Steam's.

## [0.0.75] - 2026-10-09

- Recommendations no longer need Director or cast properties in your notes: for every note that matches a Plex item, the item's director, writers, main cast, studio and genres (and a song's artist) are taken from Plex for ranking only. Nothing is written to your notes. A book's author also comes from a "Title by Author" file name when the note has no author property.

## [0.0.74] - 2026-10-09

- New recommendations page ("Open recommendations" command, or the sparkles in the ribbon): for movies and TV, music, games and books, what you haven't rated or haven't watched (read, played) yet that's most like what you rated ⭐⭐⭐⭐ or 🩷, from your notes and from Plex items you have no note for. Each says why ("Like Arrival and Sicario · Denis Villeneuve, Sci-Fi"). People in common (director, writer, cast, studio, author, artist, developer, publisher) count most, then genres, styles and moods, and a 🩷 counts twice a ⭐⭐⭐⭐.
- Each suggestion has "Not interested" (undo under Settings → Remembered choices), and a Plex item with no note has "Make a note".

## [0.0.73] - 2026-10-09

- The plugin is now called Media Manager. Its folder, settings and hotkeys stay as they were.
- Settings are reorganised: Connections (Plex, Steam and the other sources, each with a Test button), Syncing (what a sync may change), New notes (genres, file names, images), Libraries, and Remembered choices (notes chosen for items, items skipped every time, notes always ignored, and values and links kept as they were, which can now be forgotten). Settings have clearer names: "Start replacements ticked" (was "Tick differences to start with"), "Rename notes to the file name format" (was "Fix names of existing notes"), "Update play counts", "Update ratings from Plex", "Move statuses forward", "Update in the background", "Recognise existing notes by", "Status and tag values".
- Square brackets in file names have their own replacements under New notes → Characters in file names, "[" becoming "(" and "]" becoming ")" to start with (before, they were dropped along with the other characters).
- Commands are renamed: "Sync with Plex and Steam", "Check notes against sources…", "Check one property: …", "Check this note", "Fix year-only dates", "Add a movie, show, game or book…" and "Why isn't this imported?…".

## [0.0.72] - 2026-10-09

- New "Apply to the rest of this group" button in change pop-ups: it applies to the remaining notes in the same group only (same library, same properties changing), with the same lines unticked, then asks again at the next group. It shows how many are left in the group.
- Song notes match when the artists differ beyond the first: "Juanes, Mon Laferte", "Juanes & Mon Laferte" and "Juanes ft. Mon Laferte" (or feat.) all match a note named "Juanes - …", either way round, and featured artists in the title ("Aurora (ft. Mon Laferte)") are ignored.

## [0.0.71] - 2026-10-09

- While it works out the changes for existing notes (before the first pop-up), the notice now counts along ("Checking existing notes: 120 of 900 (Heat)…") instead of sitting on "Checking existing notes…".

## [0.0.70] - 2026-10-09

- The list of notes that match nothing now says why for each note with a link: what the link is to in Plex (an album or artist, an episode, something no longer in Plex), that its library isn't synced or is set to Skip, or that another note is already matched to that item. Notes without a link say so.

## [0.0.69] - 2026-10-09

- Import and sync and the checks now ask about existing notes grouped by library, then by what changes: all the notes where only the Link changes, then those where the Link and the Rating change, and so on, fewest changes first. Each pop-up says which group it's in (for example "Movies · Link (3 of 12)"). Every note's changes are worked out before the first pop-up, so a check takes a while before it starts asking.
- Plex playlists: a song Plex left out of a batch lookup is now looked up on its own, so one missing song no longer makes others show as "not in Plex any more". A note whose Link is to an album or artist says so.

## [0.0.68] - 2026-10-09

- Every property in a change pop-up can be edited now, including the ones it isn't changing and the file name. An edited one turns bold in the accent colour and is saved when you press Apply (an edited file name renames the note). A duration or page count typed as a number is saved as a number.
- Song links now open the song's album in Plex (Plex has no page for a single track), with the track's key kept in the link (`&track=…`). "Check against sources: Link" offers to replace a song's old link, ticked.

## [0.0.67] - 2026-10-09

- Book years are much more reliable. Open Library's "first published" year is its earliest edition's, so one miscatalogued edition (often "1900") or a duplicate record holding only a reprint gave wrong years. Now the year must be borne out by other editions, and every Open Library record of the same book by the same author is compared (taking the earliest). Book lookups by title pick the record with the most editions.
- Book dates get the day and month from Google Books when it has a full date in that first-publication year.
- A check never makes a date vaguer: a year-only date from a source doesn't replace your full date from the same year, and one from another year starts unticked.
- Pop-ups point out a duration (or a book's page count) that isn't a number, in red.

## [0.0.66] - 2026-10-09

- Change pop-ups (Import and sync, and checks against sources) now show every property of the note, plus its file name. The ones that would change have their name in bold, in your theme's accent colour; the rest are listed below them as "No change".
- Checks can compare the file name too ("File name" in "Check existing notes against sources", and a "Check against sources: File name" command): a note whose name doesn't follow its library's file name format is offered a rename. "Check this note against sources" includes it.

## [0.0.65] - 2026-10-09

- New "Plex playlist" view for Bases (Obsidian 1.10 and later): it lists the Base's songs in its order, with a "Send to Plex" button. Plex gets a music playlist of those songs (named after the view, or the "Playlist name in Plex" view option). A playlist with that name already in Plex has its songs replaced. A pop-up shows what goes in, and what's left out and why, before anything is sent.
- New commands "Check against sources: <property>", one per property: every note, that property only. Use "Apply to all the rest" for the properties it gets right, and review the others one by one.
- A check only converts ratings to the star scale, or offers to send them to Plex, when the rating property is among those checked.

## [0.0.64] - 2026-10-09

- New command "Check this note against sources": the full check (every property) of just the note you have open, books included. A notice says whether it changed, already matched, or matches nothing.
- New command "Check notes with a year-only date against sources": finds every note whose date is only a year (or the 1st of January a year became) and checks just its date. A fuller date from the same year starts ticked.

## [0.0.63] - 2026-10-09

### Changed
- Release dates are always full dates Obsidian can read: when a source only has the year (some Steam games, HowLongToBeat, Open Library, OMDb without a release date), the date is the 1st of January of that year (YYYY-01-01); a year and month becomes the 1st of the month. "Check existing notes against sources" offers this for notes that have just a year.

## [0.0.62] - 2026-10-09

### Fixed
- "Apply to all the rest" no longer applies, in the notes it skips showing, anything that would have started unticked there: a link of yours being replaced, a status of your own (like "revisit"), a rating or image of yours. Those are only ever changed in a pop-up you see. As before, it still leaves out whatever you unticked in the pop-up where you pressed it.

## [0.0.61] - 2026-10-09

### Fixed
- "Your rating in Plex" now sends the rating you chose: if you edit the note's converted rating (say ⭐⭐⭐⭐ back to ⭐⭐⭐), that's what goes to Plex, not the first suggestion. The "Your rating in Plex" line can also be edited on its own: type 💣, ⭐⭐, ⭐⭐⭐, ⭐⭐⭐⭐, 🩷 or a number of stars (1–5); that wins over the note's.

## [0.0.60] - 2026-10-08

### Added
- Book notes get their ratings converted to the star scale too, in "Check existing notes against sources": every book note with a rating in the earlier scale is offered the same rating as 💣 ⭐⭐ ⭐⭐⭐ ⭐⭐⭐⭐ 🩷, whether or not Open Library finds the book, and whatever properties are ticked for the check. The rating property is the Books library's, or the name your other libraries use for theirs (such as "Rating").

## [0.0.59] - 2026-10-08

### Changed
- One rating scale for everything, matching Plex's stars: 💣 (1 star), ⭐⭐ (2), ⭐⭐⭐ (3), ⭐⭐⭐⭐ (4), 🩷 (5), empty for none. Music uses it too.
- Converting your ratings: whenever a pop-up opens for a note whose rating is still in the earlier scale (any sync with "Ask before every change" on, "Check existing notes against sources", or "Use an existing note"), it shows the rating with the same rating in the new scale, ticked: say ⭐⭐⭐ (the earlier 7–8) → ⭐⭐⭐⭐, or a song's ⭐⭐⭐⭐⭐ → 🩷. Accept it, edit it, or untick it to keep yours; either way that note isn't asked about again (Skip asks again next time). Until then its rating is read the earlier way, so it's never misread or sent to Plex wrong. New notes are written in the new scale.

## [0.0.58] - 2026-10-08

### Changed
- The approval pop-up shows ratings with the stars Plex displays for them, out of five, e.g. "⭐⭐ (3 stars in Plex)", instead of Plex's number out of 10. Your current Plex rating shows its half stars too ("3.5 stars in Plex").

## [0.0.57] - 2026-10-08

### Changed
- Music libraries rate in plain stars, one per two points in Plex: ⭐ (Plex 1–2), ⭐⭐ (3–4), ⭐⭐⭐ (5–6), ⭐⭐⭐⭐ (7–8), ⭐⭐⭐⭐⭐ (9–10), both when writing song notes and when reading them (to send to Plex or compare). Everything else keeps 💣 ⭐ ⭐⭐ ⭐⭐⭐ 🩷.

## [0.0.56] - 2026-10-08

### Changed
- Ratings read from notes: ⭐⭐⭐⭐⭐ (as in song notes) now counts as 10 in Plex, like 🩷; ⭐⭐⭐⭐ counts as 8.

## [0.0.55] - 2026-10-08

### Changed
- The emoji rating source is now called "Your rating (💣 ⭐ 🩷)".

## [0.0.54] - 2026-10-08

### Changed
- Ratings in emoji use your scale: 💣 for Plex's 1–2, ⭐ for 3–4, ⭐⭐ for 5–6, ⭐⭐⭐ for 7–8, 🩷 for 9–10, and empty for no rating. Sending a rating to Plex uses the top of each pair (💣 2, ⭐ 4, ⭐⭐ 6, ⭐⭐⭐ 8, 🩷 10). The approval pop-up shows ratings this way too, with Plex's number.
- Notes still in the old emoji (one ⭐ per star) are brought into the new scale from Plex's ratings on the next sync with "Keep ratings up to date" on, or by "Check existing notes against sources" (asked first, as always); they're never sent to Plex as they are.

## [0.0.53] - 2026-10-08

### Fixed
- Google Books: when it answers "busy" (503) or "too many requests" (429), which happens most without an API key, the plugin waits and tries again twice before giving up (book summaries then come from Open Library, as before). The Test button now says what that means, and suggests adding a free key when there's none.

## [0.0.52] - 2026-10-08

### Changed
- The "Change this note?" pop-up's columns are now **Existing** and **New** (was Now and New).

## [0.0.51] - 2026-10-08

### Changed
- **Check existing notes against sources** now compares every property set up in a library, and fills in any that a note is missing or has empty (offered ticked), including covers: a Plex poster is downloaded into Images when approved, and WideImage and game covers are linked. All properties start ticked in its list (your earlier choice is reset once).
  - Status: compared too; a change only starts ticked when it moves forward (pending → started → completed). Not compared for books.
  - Ratings: where your note's rating differs from Plex's, both ways are offered, unticked: use Plex's in the note, or send yours to Plex ("Your rating in Plex"). Tick the one you want.
  - tags: the source's tag is added to the note's tags; your own tags stay.
  - Play counts, playtime, last played, Steam collections and fixed text are compared like any other value.

## [0.0.50] - 2026-10-08

### Added
- A way to check every connection in Setup, like Steam's: **Check Plex** (connects with the server address and token, and says how many libraries it found), and **Test** buttons for the SteamGridDB API key and the Google Books API key (Google Books can be tested with no key, too). OMDb already had one.

## [0.0.49] - 2026-10-08

### Changed
- "Check existing notes against sources": an image property (Image, WideImage) that already holds a link to an image in your vault (starting with `[[`) is an image you set yourself, so its replacement is offered unticked, whatever "Tick differences to start with" says. Tick it if you do want the source's.

## [0.0.48] - 2026-10-08

### Changed
- Book summaries now come from **Google Books** (the publisher's description), found by ISBN or by title and author; Open Library's description is only used when Google Books has none. This applies to "Add something new" and to "Check existing notes against sources", which offers the Google Books summary where a note's differs (ticked, with "Tick differences to start with" on). Everything else about books still comes from Open Library. A Google Books API key is optional (Setup → Adding things not in Plex or Steam); without one there's a daily limit.
- Books: "Fiction" is left out of a book's genres when it has any other genre from your **Genres to keep** (it stays when it's the only one).

## [0.0.47] - 2026-10-08

### Added
- **Games: your Steam collections (desktop only)**, a new property source: the names of your own Steam collections a game is in (Favorites included; Hidden and dynamic, filter-built collections aren't). Add a property with this source to the Steam library (say "Collections"). Steam only keeps your collections in its own files on your computer, so they're read in the desktop app only, from Steam's folder (the usual place, or the new **Steam folder** setting under Setup → Steam). Every sync on the desktop keeps the property in step with your collections; on your phone it's left alone. **Check Steam** now also says how many collections it found. Collections are only read, never changed in Steam.

## [0.0.46] - 2026-10-08

### Added
- **Romance** is added to **Genres to keep**, for everything except music.
- **Genres to leave out** (each library's settings): genres never written for that library, even when they're in Genres to keep. Your music libraries leave out Romance.

## [0.0.45] - 2026-10-08

### Added
- **Send ratings to Plex** (Settings → All libraries, off to start): when you rate something in a note (a "Your rating" property, stars or emoji) and Plex has no rating, or still has the one the two last agreed on, a sync offers a "Your rating in Plex" line in the approval pop-up; applying it sets that rating in Plex. Only with "Ask before every change" on, so nothing is sent without you seeing it. Untick it to keep Plex's as it is (not offered again while your note's rating stays the same).
- Music: a track's own moods (Plex's "Mood") are read when a music library has a property set to "Music: moods". The library listing leaves them out, so each track is fetched when its note is made or filled in; a track without moods of its own gets its album's.

### Changed
- Ratings: the plugin now remembers the rating each note and Plex last agreed on, so a rating you change in a note is no longer replaced with Plex's old one by "Keep ratings up to date". A rating changed in Plex still comes into the note.

## [0.0.44] - 2026-10-08

### Changed
- Music: track lengths are no longer recorded. Duration is gone from the music defaults, and removed once from your music libraries' properties (add it back in a library's settings if you ever want it). Existing notes aren't changed.
- Books: the page count goes in **Duration**, like other media's length. The Books library's "Pages" property is renamed to Duration once (rename it back in its settings if you prefer). Existing notes aren't changed; "Check existing notes against sources" can fill Duration in.

## [0.0.43] - 2026-10-08

### Changed
- In the "Change this note?" pop-up, every offered replacement of a value already in a note (links, durations, and anything "Check existing notes against sources" finds) now starts ticked, so applying uses the source's value; untick the ones to keep. This is the new **Tick differences to start with** setting (Settings → All libraries, on). Turn it off to go back to ticking only clear-cut fixes (empty values, durations written in hours, search links, genres).

## [0.0.42] - 2026-10-08

### Added
- Every sync now points out notes that match nothing: a note in a library's folder with nothing for it in that source (a note in Movies that isn't in your Plex movies, a note in Video Games that isn't in your Steam library). After the sync, a pop-up lists them, each with **Open** and **Always ignore** (for notes that are fine as they are, like something added with "Add something new" that isn't in Plex or Steam yet, or an index note). The sync's summary counts them too. Ignored notes are listed under Settings → Skipped every time, with **Stop ignoring**, and stay ignored if you rename or move them. "Check existing notes against sources" uses the same list.

## [0.0.41] - 2026-10-08

### Changed
- **Check existing notes against sources** (command) replaces "Check genres of existing notes". It now compares every property you choose, not just Genre:
  - First, a window lists the properties your libraries use (Genre, Summary, Date, Duration, Link, Author, Pages, Main Story…), each with the source that fills it and the libraries that have it. Tick the ones to compare; your choice is remembered. Covers start unticked; status, play counts, playtime and ratings aren't offered, since syncs keep those up to date.
  - Each note matched to a Plex item or Steam game, and each book note (via Open Library, looked up by title and author when it has no Open Library link), is compared with its source, and you're asked about each difference in the usual pop-up, with yours and the source's side by side. Empty values, durations written in hours, search links and genres are offered ticked; any other difference starts unticked, so your value stays unless you tick it. A value you keep isn't offered again.
  - At the end, a report says what changed and lists the notes in your libraries' folders that matched nothing; click one to open it.

## [0.0.40] - 2026-10-08

### Added
- **Keep status up to date** (Settings → All libraries, off to start): every sync also moves "Watched or played status" properties forward in existing notes, as Plex and Steam change: pending → started → completed for movies and shows, and pending → started once you've played a game (with the values set under each library's property values). A status never moves back, and one of your own, such as revisit or abandoned, is never changed. An empty status is filled in. With asking on, it's shown in the approval pop-up first, like everything else. The background schedule (**Update automatically**) does this too when it's on.

## [0.0.39] - 2026-10-08

### Added
- **Check genres of existing notes** now covers book notes too (every note in the Books library's folder), comparing their genres with Open Library's subjects (kept ones only).
  - A note with an Open Library link is checked against that book.
  - A note without one is looked up on Open Library by its title and Author (a name like "Dune by Frank Herbert" is searched as "Dune", by Frank Herbert). The pop-up says which book was found (title, author, year) so you can check it's the same book, and also offers its Open Library link. Wrong book? Press Skip. If you untick the link, that note isn't looked up again.

## [0.0.38] - 2026-10-08

### Added
- **Check genres of existing notes** (command): goes through every note matched to a Plex item or Steam game, compares its Genre with the source's, and shows the "Change this note?" pop-up where they differ. The genres offered are the note's own that are in **Genres to keep**, plus the source's that are (Steam's store tags included). So unwanted genres drop out and missing ones are added. Remove any with ×, or untick to keep the note's as they are, and it won't be asked about again. It always asks, even with "Ask before every change" off, and changes nothing but genres. It's slow, because each item's full details are fetched (Steam's spaced out, about one game every second and a half), so it's a command rather than part of every sync.

## [0.0.37] - 2026-10-08

### Added
- Game genres now include the Steam store's player tags (the "Mystery", "Comedy", "Detective"… shown on a game's store page) that are in your **Genres to keep**. Steam's official genres are few (DinoCop's are only Adventure, Casual and Indie), so this is how Mystery and Comedy get in. Tags not on your list are left out; with the list empty, tags aren't used at all.

## [0.0.36] - 2026-10-08

### Added
- Fixing durations in existing notes: when a note's Duration (a property set to "Duration in minutes") differs from Plex's, syncs show the "Change this note?" pop-up with both. Only when "Ask before every change" is on.
  - The same length written as hours (2.3 for 138 minutes) or as text ("2h 18m") is offered ticked, so "Apply to all the rest" fixes them all at once.
  - Any other difference is offered unticked. Keep your value and it isn't offered again, unless it changes.

## [0.0.35] - 2026-10-08

### Fixed
- The "Change this note?" pop-up listed an empty playtime or play count property (such as Progress) twice when it was both marked to be filled in and kept up to date. It's now offered once.

## [0.0.34] - 2026-10-08

### Added
- **Genres to keep** (Settings → All libraries): only these genres are written to notes, in every library, whether a note is new or being filled in. If an item has three genres and one is on the list, only that one is written. Other names count too: "Science fiction" becomes Sci-Fi, "Action & Adventure" becomes Action and Adventure, "Music" becomes Musical. Starts with your list: Action, Adventure, Biography, Collecting, Comedy, Crime, Documentary, Dystopian, Fantasy, Fiction, Fitness, History, Horror, Memoir, Musical, Mystery, Puzzle, Rhythm, Sci-Fi, Science, Self-Help, Simulation, Strategy, Thriller, Trivia, Western. Empty the box to keep every genre.

### Fixed
- With "Include free-to-play games" on, Steam is now also asked for free games you added to your library but haven't played, and for newer games Steam hasn't finished reviewing. Before, only free games you had played were listed.

## [0.0.33] - 2026-10-08

### Added
- Fixing links in existing notes: when a note's Link doesn't point to its item (for example a Steam search link like `store.steampowered.com/search/?term=…`, rather than the game's store page), syncs show the "Change this note?" pop-up with the note's link and the right one. Only when "Ask before every change" is on: a link that's already there is never replaced without asking.
  - Search links (Steam's, Google's and the like) are offered ticked, so they're replaced unless you untick them; "Apply to all the rest" fixes them all at once.
  - Any other link is offered unticked, so it's kept unless you tick it. Keep it and you won't be asked about it again, unless the link changes.
  - You can edit the new link before applying.

## [0.0.32] - 2026-10-08

### Added
- **Use an existing note…** in the pop-up for a new note: for an item you already have a note for under a different name. Search your notes and pick it; the item is then tied to that note for good. Syncs never offer to create it again and never rename the note (it keeps your name for it, and stays tied if you rename or move it yourself). Next, a pop-up offers to fill in every property the note is missing or has empty; nothing already there is changed. Play counts and ratings are kept up to date there as usual, when switched on. Works in "Add something new" too.
- **Merged with existing notes** (Settings, at the bottom): the items tied this way, each with an Unmerge button.

## [0.0.31] - 2026-10-08

### Added
- **Keep ratings up to date** (Settings → All libraries, off to start): every sync also updates properties set to "Your rating" (stars or emoji) in existing notes when you've changed the rating in Plex. A note keeps its rating if the item has none in Plex. Like play counts, the change is shown in the approval pop-up first when asking is on.
- The background schedule (now **Update automatically**) updates ratings too when that's on, and play counts only when "Keep play counts up to date" is on.

## [0.0.30] - 2026-10-07

### Changed
- The **All libraries** section of the settings is now collapsible, and closed until you open it, like Setup.

## [0.0.29] - 2026-10-07

### Removed
- Documentary detection by genre. Documentaries are now only the items in libraries set to Documentaries (such as Documentaries and Documentary Series). A movie or show in another library gets its note from that library's settings, even with the Documentary genre. Documentaries still never list "Documentary" as a genre.

## [0.0.28] - 2026-10-07

### Changed
- Settings page rearranged:
  - **Setup** (collapsed until you open it) comes first, with the Plex server, Steam and OMDb keys and accounts.
  - **All libraries** comes second. The "Replace …" choices are indented under "Characters in file names".
  - **Libraries** comes third, with the libraries indented under it.
  - **Skipped every time** is its own collapsible section at the bottom.
- The "Detect documentaries by genre" setting is gone from the page. Syncs keep working as before: movies and shows with the documentary genre still use your documentaries library's settings.

## [0.0.27] - 2026-10-07

### Fixed
- Book genres from Open Library no longer start with "genre:" (e.g. "genre:Fiction" is now "Fiction"). Open Library's other tags, such as New York Times list codes ("nyt:…"), are left out, as are repeated genres.

## [0.0.26] - 2026-10-07

### Added
- Book file names can use `{{author}}` (all the book's authors, separated by commas), e.g. `{{title}} by {{author}}`. A trailing "by" is dropped when a book has no author.

## [0.0.25] - 2026-10-07

### Fixed
- OMDb key: spaces and invisible characters picked up when copying are now removed (these made OMDb answer 401), and pasting the link from OMDb's email works too. The key is shown in plain text so you can check it.

### Added
- A **Test** button next to the OMDb API key, which tries the key and says whether it works.
- When OMDb refuses a search, the message now gives OMDb's own reason (for example "Invalid API key!" or "Request limit reached!").

## [0.0.24] - 2026-10-07

### Added
- **Add something new** (command): make a note for something that isn't in Plex or Steam yet. Choose Movie, TV show, Video game or Book and the library to add it to, search, and pick a result; the approval pop-up shows the note (editable, with cover choices for games) before it's made, and the note opens. If a note for it already exists, that note opens instead.
  - Movies and TV shows come from OMDb (needs a free OMDb API key: Settings → Adding things not in Plex or Steam), with genres, plot, release date, runtime (minutes), rating, directors, writers, cast, countries, the poster (linked) and the IMDb page as Link.
  - Games come from the Steam Store (any Steam game, with the same details as your own games) and HowLongToBeat (games on other platforms, with platforms, year, Main Story and cover). No key needed.
  - Books come from Open Library: authors, first published year, pages, a few subjects as Genre, description, ISBN, cover (linked) and the Open Library page as Link. No key needed. They go in a new **Books** library (`Media/Books`) with its own settings; book property sources: authors, number of pages, ISBN.
- When a movie or show added from IMDb later appears in Plex, the sync recognises its note through the IMDb ID (even under another title) instead of making a second one. Plex is now asked for each item's IMDb ID when reading a library.

## [0.0.23] - 2026-10-07

### Changed
- HowLongToBeat's Main Story is now in whole minutes (e.g. Portal 2: 515), like Plex durations, instead of hours. Notes that already have it keep their hours value.

## [0.0.22] - 2026-10-07

### Changed
- HowLongToBeat: only the Main Story time is used. Main + Extras, Completionist and "all styles" are gone from the property sources and the game defaults, and properties using them are removed from your library settings. (Notes that already have them keep them.)

## [0.0.21] - 2026-10-07

### Added
- HowLongToBeat: game notes can get Main Story, Main + Extras and Completionist times (hours), plus "all styles" and a link to the game's HowLongToBeat page as other sources. They're looked up by the game's name (an exact match only, preferring the same release year, so a note never gets another game's times) and shown in the approval pop-up like any value. The first three are in the game defaults; a Steam library still on the 0.0.19 defaults gets them added.
- Cover picker: in the approval pop-up, a game's Image shows covers to pick from: Steam's portrait cover, HowLongToBeat's cover, and, with a SteamGridDB API key (optional, new setting in the Steam section), up to 8 SteamGridDB portrait covers. Click one to use it; the link can still be edited by hand. A game with no Steam portrait gets HowLongToBeat's cover.

### Changed
- Checked against the live Steam API and store: the Steam code now has been run on real data, not just test data.

## [0.0.20] - 2026-10-07

### Fixed
- A note whose name matches more than one item (say a plain `Black Sheep` note, with both the 1996 and 2006 films in Plex) was silently left alone, and neither item got a note. Now a pop-up asks which item the note is for. The chosen item is treated as the note's (so you're offered the rename to `Black Sheep (2006)`, its Link and so on, as usual), and the other items get their own notes. "None of these" gives every item a new note; "Skip" leaves things as they were for this sync.

### Added
- Command "Explain why an item is or isn't imported": paste a Plex or Steam link, or type part of a title, and see what a sync does with that item and why: no note yet (and where it would go), a note linked to it, a note matched by name (and which other items match it too), "Skip every time", its library set to Skip or not loaded, an episode or album link, or not in Steam's list. Nothing is changed.

## [0.0.19] - 2026-10-06

### Added
- Steam: set a Steam Web API key and your Steam account in the new Steam section (and press Check) to get a **Steam** library, type Video games, folder `Media/Video Games`. Every game you own, plus free-to-play games you've played (switchable), gets a note with Genre, Release Date, Total Playtime (hours), Status (`started` once played, otherwise `pending`), Link (Steam Store page), Image (portrait cover, linked), WideImage (landscape header, linked) and tags (`video_game`). Also available: playtime in the last 2 weeks, last played, developers, publishers, platforms, Metacritic score and description. Everything else works as for Plex: matching existing notes, renaming, fill-ins, the approval pop-up (cover links can be edited there), Skip every time, and play counts, where "Keep play counts up to date" and the background schedule also update Total Playtime.
- Plex and Steam each work on their own: the sync uses whichever is set up.

### Changed
- The plugin is now called **Media Import and Sync**, and its command "Import and sync media". (Its folder in `.obsidian/plugins` stays `plex-media-notes`, so your settings are kept.)

## [0.0.18] - 2026-10-06

### Added
- "Skip every time" in the approval pop-up: the Plex item is added to an ignore list, and every later sync (including background play count updates) passes over it completely: no new note, rename, fill-in or play count. Ignored items still count when matching, so their notes are never taken for another item.
- Settings → All libraries → Skipped every time: lists the ignored items with their library and date, each with "Un-ignore", plus "Un-ignore all". An un-ignored item is asked about again on the next sync.

## [0.0.17] - 2026-10-06

### Fixed
- Approval pop-up: property names no longer get squeezed into a column one letter wide. When the pop-up is narrow (a phone or a small window), each property is shown as a block instead: tick box and name, then "Now" and "New" underneath at full width.

## [0.0.16] - 2026-10-06

### Added
- Edit before saving: in the approval pop-up every new value can be edited. Lists such as Genre show each item as a chip with × to remove it and a box to add more (Enter or comma); text and numbers are edit boxes; the file name can be edited too, for renames and new notes (characters that can't be in file names are replaced as set in settings). Clearing a value that would be filled in leaves it out. Edits apply to that note only; "all the rest" still only repeats the unticked lines. The downloaded image can be unticked but not edited.

## [0.0.15] - 2026-10-06

### Changed
- The approval pop-up is much bigger (up to 1000 px wide and most of the window's height, scrolling when needed) and shows a table: for an existing note each line has what's in the note **now** next to what it will be, with *Empty* in italics when there's nothing; new notes list each property and its value. Unticked lines are crossed out. Long values such as summaries are shown in full.
- Releases now include a `styles.css`; install it next to `main.js` and `manifest.json`.

## [0.0.14] - 2026-10-06

### Added
- The approval pop-up has a tick box on every line: the rename, each property to fill in, each play count update, and each property of a new note. Untick what you don't want; Apply does only what's ticked (if nothing is, the note is skipped). In a new note an unticked property is added empty (and an unticked image isn't downloaded). "Apply to all the rest" / "Create all the rest" keep the same lines unticked for the rest of the sync.

## [0.0.13] - 2026-10-06

### Added
- Ask before every change (on by default): before creating a note, or changing an existing one in any way (renaming, filling in properties, updating a play count), a pop-up shows the note and exactly what will happen: the new name, each property and value to add, each play count's old and new value, or for a new note its file name and every property. Choose Apply (or Create), Skip, Apply to all the rest (or Create all the rest, which covers only that kind: changes or new notes), or Stop. Closing the pop-up skips the note. Nothing is written, and no poster downloaded, until you approve. Background play count updates ask too.

## [0.0.12] - 2026-10-06

### Added
- Property names in Settings → each library → Properties now suggest the properties already used in your vault as you type, most used first. Pick one, or keep typing a new name.

## [0.0.11] - 2026-10-06

### Added
- Keep play counts up to date (off by default): every sync also updates properties set to "Play count" in existing notes, in all libraries. It's the only property whose existing value is ever replaced.
- Update play counts automatically (Off by default, shown once the above is on): every hour, 6 hours, 12 hours or once a day, play counts are updated in the background while Obsidian is open. Only play counts: no notes are created, renamed or filled in. The schedule survives restarts, and if Plex can't be reached it quietly tries again an hour later.

### Changed
- "Play count" for a TV show falls back to the number of episodes watched when Plex has no total.

## [0.0.10] - 2026-10-06

### Added
- Music: set a music library's Type to "Music" to get one note per track. File names can use `{{artist}}`, `{{title}}`, `{{album}}`, `{{albumartist}}`, `{{track}}`, `{{disc}}` and `{{year}}` (default `{{artist}} - {{title}}`), and the default properties are Artist, Album, Track, Genre, Date, Duration (`4:24`), Link, Image (the album cover, saved once per album) and tags (`music`). New property sources: artist, album artist, album, track number, disc number, styles, moods, and duration as a clock. Genres, styles, moods, label and dates come from the track's album. Music libraries start as Skip.
- Every library now has its own folder, file name, properties and property values, in its own section of the settings. Your current folders, file name, properties and values are copied into each existing library. Character replacements, the images subfolder, renaming and documentary detection stay plugin-wide.
- Match existing notes by (per library): Plex link, title, title and year, or file name; Plex link or file name; or Plex link only.
- Fill in existing notes: each property has a switch to add it to existing notes that match a Plex item when it's missing or empty there. On by default for Link and Summary. Values already in a note are never replaced, and nothing else changes.

### Changed
- Documentary-genre items from other libraries now use your Documentaries library's settings (folder, file name, properties).
- A note whose Link points at another Plex item no longer matches by name (e.g. a `Dune` note linked to the 1984 film no longer stops a note for the 2021 one).
- A note named like `Airbag 2` (numbered because the name was taken) counts as correctly named and isn't renamed.
- Big libraries are read from Plex in pages of 500.
- The command is now "Create notes for new Plex items".

## [0.0.9] - 2026-10-06

### Changed
- "Your rating" is now in stars, 0–5, as shown in Plex, instead of Plex's internal 0–10. Half stars round up (2½ → 3).

### Added
- Property source "Your rating (⭐ emoji, 🩷 for 5 stars)": 1 star → ⭐, 3 stars → ⭐⭐⭐, 5 stars → 🩷. Half stars round up.

## [0.0.8] - 2026-10-06

### Added
- Settings → Characters in file names: choose what `:`, `?`, `/`, `"`, `*` and `#` (and, together, `\ < > | ^ [ ]`) become in file names, instead of always dropping them. For example `:` → `-` turns `Mission: Impossible` into `Mission- Impossible (1996)`. Empty still drops the character. A preview shows the result as you type. This applies to new notes and, with "Fix names of existing notes" on, renames existing ones to match.

## [0.0.7] - 2026-10-06

### Added
- Existing notes that match a Plex item are renamed to the file name format (by default `Title (Year)`), so a note called `Heat` becomes `Heat (1995)` and characters that can't be in file names are dropped. Only the file name changes; the note's contents and properties are untouched, and links to it are updated according to Obsidian's "Automatically update internal links" setting. The note stays in its folder. A note that could belong to more than one Plex item (say `Dune`, with both the 1984 and 2021 films in Plex) is left alone, as is a rename whose new name is already taken. Turn it off with Settings → Fix names of existing notes.

## [0.0.6] - 2026-10-06

### Fixed
- Settings no longer jump back to the top when you press a button (add, remove, move or reset a property, or load libraries). Changing a property's Plex source no longer redraws the page at all, except when switching to or from "Fixed text".

## [0.0.5] - 2026-10-06

### Changed
- New notes get every property in Settings → Properties, even when Plex has no value for it. Those are left empty (an empty list for list properties such as Genre or Cast) so you can fill them in by hand.

## [0.0.4] - 2026-10-06

### Added
- A third watch status, `started`, for a movie stopped part way through or a show with some but not all episodes watched. Its word can be changed in Settings → Property values, like `completed` and `pending`.

## [0.0.3] - 2026-10-06

### Added
- Settings → Properties: choose which properties new notes get, what each is called, which Plex information fills it, and their order. Besides the original fields you can pick tagline, original title, year, duration as text (1h 52m), content rating, studio or network, directors, writers, cast, countries, Plex collections and labels, critic, audience and your own ratings, date added, date last watched, play count, number of seasons and episodes, IMDb, TMDB and TVDB IDs, or a fixed text. "Reset to defaults" brings back the original eight properties.
- Settings → Property values: the words used for watched and not-watched status, and the tag for movies, TV shows and documentaries.

### Changed
- Documentaries no longer list "Documentary" among their genres.

## [0.0.2] - 2026-10-06

### Changed
- Posters are now saved next to the notes, in an `Images` subfolder of the movies, TV shows or documentaries folder (e.g. `Media/Movies/Images`), instead of `Media/Posters`. The Posters folder setting is replaced by "Images subfolder". Posters already downloaded to `Media/Posters` aren't moved.

## [0.0.1] - 2026-10-06

### Added
- First version. The "Create notes for new Plex movies and shows" command (also the clapperboard ribbon button) reads your Plex libraries and creates a note for every movie, TV show and documentary that doesn't have one yet.
- New notes go to `Media/Movies`, `Media/TV Shows` or `Media/Documentaries`, and get the properties Genre, Summary, Date, Duration (minutes), Status (`completed` if watched, otherwise `pending`), Link (opens the item in Plex Web), Image (poster saved to `Media/Posters`) and tags (`movie`, `tv_show` or `documentary`).
- Existing notes are never changed. A note counts as existing if its Link points at the Plex item or its file name matches the title (with or without the year).
