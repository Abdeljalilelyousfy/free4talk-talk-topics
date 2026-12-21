# Submitting Talk Topics to the Free4Talk App Store

Replace `YOUR-USERNAME` everywhere below with your GitHub username.

## 1. Put it on GitHub Pages

1. Create a **public** repository named `free4talk-talk-topics` on GitHub. Leave it empty: no README.
2. Push this folder to it (or upload the files on github.com).
3. In the repository, go to **Settings → Pages**. Set *Source* to "Deploy from a branch", choose branch `main` and folder `/ (root)`, then click Save.
4. After 1–2 minutes, check that this opens and shows the app in preview mode:
   `https://YOUR-USERNAME.github.io/free4talk-talk-topics/talk-topics/`

## 2. Test in Developer Mode

Open a Free4Talk room with `?app-store-dev=true` added to the URL. Go to App Store → Add New App, and use the URL from step 1. Try it with a friend in the same room.

## 3. Send the request

**To:** free4talk.help@gmail.com
**Subject:** Request to Publish an External App on Free4Talk

```
Hello,

I would like to publish an External App on Free4Talk.

App Name: Talk Topics
App Description: Shared conversation topics for language practice: draw a question by category and level, pick a speaker, and run a synced speaking timer.
GitHub Username: YOUR-USERNAME
GitHub Repository: free4talk-talk-topics
App Path: talk-topics
Contact Email: YOUR-EMAIL

The app is free, has no ads, no login, and stores no personal data.
I tested it in Developer Mode.

Thank you!
```

The app name is 11 characters (the limit is 20). The description is 137 characters (the limit is 150).

## After publishing

- Do not rename or move `talk-topics/index.html` or `talk-topics/icon.png`.
- If you change the repository, folder or contact email, tell Free4Talk.
- To add questions, add them at the **end** of `topics.js`.
