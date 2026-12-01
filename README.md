# Gita Voice

Voice Q&A on the Bhagavad Gita. Browser speech in and out, one serverless function, Gemini for answers.

## Deploy (public URL)
1. Create an API key at https://aistudio.google.com/apikey
2. Create a GitHub repository and upload the **contents** of this folder (`api/` must be at the repo root).
3. On https://vercel.com choose **Add New > Project**, import the repo, keep Framework Preset "Other".
4. Add the environment variable `GEMINI_API_KEY`. Click **Deploy**.
5. Open the `https://<project>.vercel.app` URL in Chrome and allow the microphone.

## Optional settings (redeploy after changing)
| Variable | Purpose |
|---|---|
| `ACCESS_CODE` | Require a code, so strangers cannot use your quota (use letters and digits) |
| `GEMINI_MODEL` | Override the default `gemini-3.8-flash` |

## Run locally (Node 20+)
macOS/Linux: `GEMINI_API_KEY=your-key npm start`
Windows PowerShell: `$env:GEMINI_API_KEY="your-key"; npm start`
Then open http://localhost:3000

## How grounding works
The model chooses up to 3 verse references. The server discards references that do not exist and
attaches the stored Sanskrit text and transliteration. This confirms a verse exists, not that the
explanation of it is correct. The meaning comes from the model, not from a specific translation.

## Limits
- Voice input depends on the browser's speech recognition. Chrome is recommended; typing always works.
- Hindi speech output needs a Hindi voice on the device.
- The browser vendor may process microphone audio on its servers.
- Free-tier quotas apply, and Google may use free-tier data to improve its products.
- The built-in rate limit is per server instance, so it is only a basic safeguard.

Verse data: https://github.com/gita/gita (The Unlicense).
