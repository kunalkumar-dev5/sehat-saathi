# Sehat Saathi

Describe a health concern by voice or text. The app indicates whether there may be an emergency, recommends a type of doctor, suggests where to go first, lists items to take, and creates a short summary for the doctor.

This **does not make a diagnosis or recommend medicines**.

India Runs on Voice hackathon, Round 2 prototype.

## Run

```bash
docker compose up --build
```

Then open http://localhost:3000 in Chrome. No API key or `.env` file is required.

You can also run it without Docker:

```bash
cd app
python3 -m http.server 3000
```

## How It Works

| Component | Technology | API key required? |
|---|---|---|
| Listening | Browser speech recognition (Chrome, internet required) | No |
| Understanding | `app/rules.js`: keyword and rule-based symptom, duration, and age detection | No |
| Emergency screening | `app/rules.js`: checked first across the full conversation | No |
| Speech | Browser text-to-speech | No |
| Nearby facilities | Sample list in `app/data.js` | No |

Conversation flow: listening → emergency screening → required follow-up questions (duration, age, warning signs) → confirmation → result and doctor summary.

If the assistant misunderstood the response, say no during confirmation to restart.

## Test

```bash
node tests/rules.test.js
```

## Limitations

- Responses are in English, while the recognition engine can still recognize many Hindi and regional terms.
- The rules-based model cannot understand every expression. If it cannot understand a response, it asks again and provides a text input option.
- `app/data.js` contains a sample facility list. Real PHC and hospital entries must be added for the target district.
- Verify emergency numbers 108, 112, and 14416 with an official source before publishing.

## Future Work

- Expand Bhojpuri and Maithili vocabulary
- Add real district-specific PHC listings
- Add an optional AI model that falls back to rules if a key is not configured
