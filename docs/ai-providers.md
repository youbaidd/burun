# AI providers for transcription, notes and answers

Yogurt transcribes meetings and writes notes, summaries, titles and Ask answers with models on your computer. On a
slower computer, or if you'd rather pick the models yourself, AI providers can do either or both instead.

## Notes and answers

**Settings → Storage & backup → Models → Notes and answers → AI provider**. Transcripts and notes are sent to the
provider you pick; meaning search stays on your computer.

| Provider | Key | Notes |
|---|---|---|
| Anthropic (Claude) | [console.anthropic.com](https://console.anthropic.com) | Claude Opus 5.5 by default; Sonnet and Haiku 5.5 are cheaper. |
| OpenRouter | [openrouter.ai/keys](https://openrouter.ai/keys) | Hundreds of models from many companies with one key and one bill. |
| OpenAI | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | |
| Groq | [console.groq.com/keys](https://console.groq.com/keys) | Very fast open models. |
| Google Gemini | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Through Google's OpenAI-compatible API. |
| Ollama | none | Models running on your computer or another one on your network. |
| LM Studio | none | The same, with LM Studio's local server turned on. |
| Custom | if the server asks | Any server that speaks the OpenAI chat API, such as a LiteLLM proxy or vLLM. |

1. Pick **AI provider**, then the provider.
2. Paste its API key (for Ollama, LM Studio and Custom, check the address instead).
3. Press **Test**. Yogurt asks the provider for its models, which uses no tokens, and lists them in **Model**.
4. Pick a model and press **Restart and switch**. You can't switch while recording.

Turning the provider on or off, or picking another provider, restarts Yogurt. A different model, address or key
applies at once. Each provider keeps its own model, address and key, so switching back finds them. Keys are sealed with
the computer's keychain and are never shown again.

## Transcription

An AI provider can transcribe meetings too: **Settings → Storage & backup → Models → Transcription → AI provider**.
During a meeting Yogurt cuts the audio at pauses, as it does for whisper on your computer, and sends each piece (a few
seconds long) to the provider, so the transcript keeps up live without using your processor.

| Provider | Model offered first | Notes |
|---|---|---|
| OpenRouter | `openai/whisper-large-v3-turbo` | The same key as for notes, if you use OpenRouter for both. |
| Groq | `whisper-large-v3-turbo` | About $0.04 an hour of audio. |
| OpenAI | `whisper-1` | |
| Custom | none | Any server with OpenAI's `/audio/transcriptions`, such as a LiteLLM proxy or a speech server on your network. |

Press **Test** to list the provider's transcription models, pick one, and press **Save**. It applies from the next
meeting; nothing restarts. A provider and its key are shared between transcription and notes, but each keeps its own
model.

- **Privacy.** The meeting's audio is sent to the provider, a few seconds at a time, with the names of the meeting's
  attendees to help spell them. The recording itself stays on your computer.
- **No quick previews.** On your computer, Yogurt reads a line quickly while it is still being spoken. With a provider
  each reading would be paid for, so a line appears once its sentence ends.
- **When the provider can't be reached** or is busy, a piece is tried again twice. A refused key or a model the
  provider doesn't have shows as a transcription error; the recording is kept either way.
- **Models still download.** Yogurt still downloads its speech models at setup, so it can fall back to them. Skipping
  them when a provider is set is planned.

The choice is stored in `settings.json` as `speechEngine` (`cloud`), `speechProvider` and `speechProviderModels`. The
code is in `app/src/main/asr/cloudSpeech.ts`.

## Notes: good to know

- **Your own format.** **Settings → Recording & notes → Summary → Summary instructions** is added to every summary
  from then on, whichever model writes it: the sections you want, what to keep or leave out, length or tone. A
  one-time instruction when you regenerate a summary still wins for that summary.
- **Overview.** Notes with more than one topic open with a short overview: two or three sentences on what the meeting
  was for and what came of it.

- **Cost.** The provider bills each note and answer to your account. A claude.ai or ChatGPT subscription doesn't cover
  API use.
- **Prompt size.** Notes put up to about 32,000 tokens in one request (200,000 for Claude) and split longer meetings into
  parts. Ollama and LM Studio get 4,096 tokens unless you load the model with a larger context.
- **Thinking models.** Models that think out loud first (DeepSeek R1, Qwen and others) have their `<think>` part removed;
  only the answer reaches the note.
- **Ask.** With a provider, Ask finds the notes that match and answers from them. Step-by-step searching with tools
  needs the notes model on your computer for now.
- **Claude.** If Claude declines a request, Anthropic's server-side fallback retries it on another model before the note
  shows an error.

The choice is stored in `settings.json` as `notesEngine` (`cloud`), `notesProvider`, and `providerModels`,
`providerUrls` and `providerKeys` by provider. Builds that only offered Claude saved `notesEngine: "claude"`, which
still reads as the Anthropic provider.

The code is in `app/src/main/cloudNotes.ts` (providers), `app/src/main/claudeNotes.ts` (the Claude API) and
`app/src/shared/providers.ts` (the list). Adding a provider that speaks the OpenAI chat API is one entry in that list.
