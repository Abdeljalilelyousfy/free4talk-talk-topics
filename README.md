# Talk Topics: a Free4Talk External App

A shared conversation-starter for language practice in Free4Talk rooms.

- **Shared topics:** everyone in the room sees the same question. Anyone can draw a new one.
- **Filters:** 8 categories (daily life, travel, food, work, opinions, fun, culture, future) and 3 levels (easy, medium, hard). About 110 questions.
- **Pick a speaker:** randomly chooses someone in the app. Their Free4Talk name and avatar are shown, and they see "Your turn!".
- **Speaking timer:** 30 s to 3 min, synced for everyone, with a soft beep at the end. The beep is muted while the app is minimized.
- **Owner lock:** the person who opened the app can lock the controls so only they can change things.

Free, no ads, no login, and no personal data stored.

## Files

```
talk-topics/        ← the app (this folder is the "App Path")
  index.html
  icon.png          48×48
  app.js            Free4Talk connection + syncing
  topics.js         question bank (add new questions at the END)
  style.css
dev/                local Free4Talk simulator (testing only)
tools/make_icon.py  regenerates icon.png
```

## How syncing works

The OWNER is the host. Every button press is sent to the host. The host updates the state and sends it to everyone over reliable (TCP) messages. People who join later ask the host for the current state. If the owner leaves, the person with the smallest participant id becomes the host automatically.

Incoming messages are checked: only the host's state is accepted, and every value is validated.

## Test locally

```sh
cd free4talk-talk-topics
python3 -m http.server 3456
```

- Open http://localhost:3456/dev/ and click "+ Add a person" a few times. Each frame is one person.
- Open http://localhost:3456/dev/?auto=1 to run the automatic test (25 checks).

## Test inside Free4Talk (Developer Mode)

1. Open any Free4Talk room and add `?app-store-dev=true` to the URL, for example `https://www.free4talk.com/room/abcde?app-store-dev=true`.
2. Open **Application → App Store → Add New App**.
3. Enter the GitHub Pages URL of the `talk-topics` folder.

## Publish

See [SUBMIT.md](SUBMIT.md).
