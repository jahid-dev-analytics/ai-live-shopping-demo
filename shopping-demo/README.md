# Shopping Live Console

A local Facebook shopping-host demo alongside HeyGen's MIT-licensed live-streamer reference project. This console runs separately from the upstream orchestrator and uses the LiveAvatar browser SDK.

## Run locally

Requires Node.js 22.12+.

```powershell
cd shopping-demo
npm ci
npm test
npm start
```

Open http://127.0.0.1:4175 and type a comment or use a sample question. The local demo needs no account or API keys. Replace the sample information in `catalog.json` and restart the server before using it with real products.

## Optional connections

Copy `.env.example` to `.env` inside `shopping-demo`. Keep credentials only in the ignored `.env` file. Restart the server after changing it.

- **Ollama.** Start Ollama, run `ollama pull qwen3:4b-instruct`, and set `USE_OLLAMA=1`. The model selects relevant catalog fields and the server formats their values for speech.
- **LiveAvatar.** Set `LIVEAVATAR_API_KEY` to an active LiveAvatar key. Sandbox defaults to on and uses the vendor's test avatar. Click **Start avatar**, then send a question once the video connects. For an account avatar, set `LIVEAVATAR_SANDBOX=0` and `LIVEAVATAR_AVATAR_ID` and verify your plan. Select a voice and language that match the catalog responses.
- **Facebook.** Set `META_PAGE_TOKEN` with access to the stream and `META_LIVE_VIDEO_ID` from an active test broadcast. Click **Read Facebook comments**. The reader processes up to 50 recent comments per poll and is intended for small tests.
- **OBS.** Capture the browser window's broadcast preview and audio. Connect OBS to Facebook Live Producer to broadcast. The console reads comments and leaves publication to your streaming setup.

Keep the console on localhost. Stop the avatar and comment reader when the rehearsal ends. Real provider sessions require credentials and Page access.

[LiveAvatar SDK](https://github.com/heygen-com/live-avatar-js-sdk) · [Meta Comments API](https://developers.facebook.com/docs/graph-api/reference/live-video/comments/)
