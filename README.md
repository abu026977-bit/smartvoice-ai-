# SmartVoice AI — v1.0

Free, natural-sounding text-to-speech web app. 50+ languages, male & female voices,
no API key required (uses Microsoft Edge's free neural voice engine via `edge-tts`).

## Features (v1.0)
- 🌍 50+ languages
- 👨 Male voices / 👩 Female voices
- 📝 Text to speech
- ⏯️ Play / Pause / Stop
- ⬇️ WAV download
- 📱 Mobile friendly
- 🌙 Light / Dark mode
- 🎨 Premium UI
- ☁️ Ready for Render deployment
- 😀 Emotion styles (Happy/Angry/Sad/Excited/Whisper…) via optional free Azure Speech engine
- 👶 Child-like voice simulation (pitch/rate shift) on both engines

### Two engines, one app
- **Free (Edge)** — default, no signup, uses Microsoft Edge's read-aloud voices. Supports
  rate/pitch control and the child-voice pitch simulation, but **no emotion styles** — the
  underlying service doesn't expose them.
- **Azure (emotions)** — opt-in. Uses the user's own **free** Azure Speech key
  (F0 tier: ~500,000 characters/month, no credit card). Unlocks `mstts:express-as`
  styles (cheerful, angry, sad, excited, friendly, whispering, terrified, shouting) for
  voices that support them, plus the same child-voice simulation.

Get a free Azure Speech key: Azure Portal → "Speech services" resource → choose the
**Free F0** pricing tier → copy the Key and Region into the app.

**Honest note on "Crying" and "Child voice":** Azure doesn't ship a literal crying style
or a real child-voice model — those aren't publicly available for free anywhere yet.
"Sad" at high `styledegree` is the closest built-in emotion to crying, and the
child-voice option is a pitch/rate simulation on an adult voice, not a true child model.

## Run locally

```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

You also need **ffmpeg** installed locally for WAV conversion:
- Mac: `brew install ffmpeg`
- Ubuntu/Debian: `sudo apt install ffmpeg`
- Windows: download from ffmpeg.org and add to PATH

```bash
python app.py
```

Open http://localhost:5000

## Deploy on Render (free)

**Option A — one click via render.yaml**
1. Push this folder to a GitHub repo.
2. On [render.com](https://render.com) → New → Blueprint → connect the repo.
3. Render reads `render.yaml` and `Dockerfile` automatically and deploys.

**Option B — manual**
1. Push this folder to GitHub.
2. Render → New → Web Service → connect repo.
3. Environment: **Docker** (so ffmpeg installs correctly — this is why a `Dockerfile`
   is included instead of relying on Render's native Python buildpack).
4. Instance type: Free.
5. Deploy. Render builds the Dockerfile, installs ffmpeg + Python deps, and starts
   the app with gunicorn.

No environment variables or API keys are needed for v1.0 — `edge-tts` is free and
doesn't require credentials.

## Project structure
```
smartvoice-ai/
├── app.py                 # Flask backend + TTS logic
├── requirements.txt
├── Dockerfile              # includes ffmpeg for WAV export
├── render.yaml             # Render blueprint
├── templates/
│   └── index.html
└── static/
    ├── css/style.css
    └── js/script.js
```

## Roadmap

**v2.0**
- 👶 Child voice (pending an open-source model with a compatible license)
- 🎭 More voice models
- 📜 Generation history
- ❤️ Favorites
- 🔑 User accounts (needs a database — e.g. Postgres on Render — and an auth
  library like Flask-Login)

**v3.0**
- 💰 Google AdSense
- 💳 Premium subscription (Stripe integration)
- 📈 Admin dashboard
- 🌍 Public API (with API keys + rate limiting)

Each of these is a separate build — happy to scaffold whichever one you want to
tackle next.
