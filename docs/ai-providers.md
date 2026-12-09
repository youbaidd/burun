# Notes and answers with an AI provider

Yogurt writes notes, summaries, titles and Ask answers with a notes model on your computer. On a slower computer, or
if you'd rather pick the model yourself, an AI provider can write them instead:
**Settings → Storage & backup → Models → Notes and answers → AI provider**.

Transcription and meaning search stay on your computer. Transcripts and notes are sent to the provider you pick; audio
never is.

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

## Good to know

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
