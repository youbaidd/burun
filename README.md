<p align="center"><img src="app/build/icon.png" width="128" alt="" /></p>

<div align="center"><strong>Burun</strong></div>
<div align="center">Private AI meeting notes, with no bot in your call.<br />Your computer, or the AI provider you choose.</div>
<br />
<div align="center">
<a href="https://github.com/youbaidd/yougurt">GitHub</a>
<span> · </span>
<a href="docs/ai-providers.md">AI providers</a>
<span> · </span>
<a href="docs/intel-mac.md">Intel Macs</a>
</div>

## Introduction

Burun records your microphone and call audio, then transcribes and summarizes it. It names speakers from Zoom, Teams and Meet and answers questions across meetings with sources.

By default everything happens on your Mac, Windows or Linux computer. If your computer is slow, you can have an AI provider (OpenRouter, Anthropic, OpenAI, Groq, Gemini, Ollama, LM Studio or any OpenAI-compatible service) transcribe and write the notes instead, with your own API key. See [AI providers](docs/ai-providers.md).

Burun is named after the round bun eaten with chai at breakfast in India. Here it comes with malai.

## Based on Yogurt

Burun is built on [Yogurt](https://github.com/FrigadeHQ/yogurt) by [Frigade](https://frigade.com), an open-source alternative to Granola, used under the [MIT license](LICENSE). What Burun adds:

- Any AI provider for notes and answers, and cloud transcription, with your own key.
- Intel Mac builds (for example a 2017 iMac on macOS 15 with OpenCore Legacy Patcher).
- A choice of transcription model, an overview at the top of longer summaries, and your own summary instructions.

## Get Burun

There are no ready-made downloads yet. Build it on your computer: [Build and run locally](docs/building.md), or on an Intel Mac, [Burun on an Intel Mac](docs/intel-mac.md).

If you used an earlier build called Yogurt, Burun moves your meetings, notes, settings and models to its own folder the first time it opens. Enter your API keys again, and allow the microphone, call audio and calendar again when the Mac asks.

## What it does

- **Live transcripts.** Burun records calls and turns speech into text as you talk.
- **Meeting summaries.** Burun writes up the conversation and any notes you add.
- **Private by default.** Your audio, transcripts and AI processing stay on your computer.
- **Free and open source.** You can use Burun without an account.
- **Who said what.** Burun names speakers from Zoom, Teams and Meet on Mac, Windows and Linux.
- **Languages.** Pick any of 99 languages for meetings held in one, or Auto, which follows each side of the call in its own language and keeps up when someone switches languages mid-meeting.
- **Recording reminders.** Burun offers to record when a supported call starts.
- **Answers with sources.** Burun answers questions across meetings and links to the source.
- **Folders and search.** You can find meetings by folder, title, notes or transcript.
- **Copy and export.** You can copy notes or transcripts, or save both as Markdown.
- **Local MCP server.** When you turn this on, apps on your computer can read your notes, transcripts, saved audio and each meeting's calendar details (attendees' names and emails).
- **Automatic stop.** By default, Burun stops recording when it detects that your call has ended. A recording you start yourself with New note asks first instead, since it may not be a call.

## How it works

1. **Record.** Start recording your microphone and call audio; you can add your own notes.
2. **Transcribe.** Burun uses whisper.cpp and, on supported Macs, Apple SpeechAnalyzer.
3. **Summarize and ask.** A local open-weight model runs through llama.cpp.

Meeting data stays local; Burun goes online for model downloads and update checks.

<details><summary>Where your meetings, recordings, settings and models are stored</summary>

- Mac uses `~/Library/Application Support/Burun`.
- Windows uses `%APPDATA%\Burun`.
- Linux uses `~/.config/Burun`, or `$XDG_CONFIG_HOME/Burun` if set.

</details>

## FAQ

<details><summary><strong>What kind of computer do I need?</strong></summary>

<br>

> A Mac with Apple silicon and macOS 14.4 or newer, a 64-bit PC with Windows 10 (version 2004) or newer, or a 64-bit Linux computer with Ubuntu 22.04 or newer. Each needs at least 8 GB of memory. On a computer too slow to transcribe live, Burun transcribes each meeting right after it ends. On Windows and Linux, you connect your calendar with a private calendar link.

</details>

<details><summary><strong>Does Burun join my meetings?</strong></summary>

<br>

> No. Burun records your microphone and the sound playing on your computer. No bot joins the call, so let the other people on the call know you’re recording.

</details>

<details><summary><strong>Are recordings saved?</strong></summary>

<br>

> Audio is saved by default, and you can turn this off for future meetings in Settings.

</details>

<details><summary><strong>Is Burun free?</strong></summary>

<br>

> Yes. Burun is free and open source under the MIT license. No account is needed.

</details>

<details><summary><strong>Does Burun work offline?</strong></summary>

<br>

> Yes. After a one-time download of the AI models, transcription and summaries run locally on your computer.

</details>

<details><summary><strong>Does Burun train AI on my meetings? Can anyone at Burun read them?</strong></summary>

<br>

> No. Your recordings, transcripts and notes stay on your computer, and Burun has no server that receives them, so nobody at Burun can read them. The AI models run on your computer and don't learn from your meetings. Burun only goes online to download its models, check for updates and, if you add one, read your calendar link.

</details>

<details><summary><strong>Is Burun safe for confidential meetings?</strong></summary>

<br>

> Burun keeps everything on your computer: audio, transcripts and notes are never uploaded, and transcription and summaries run offline. That makes it a good fit for client calls, therapy sessions, legal work and board meetings where audio can't go to a cloud service. You can also turn off saving audio in **Settings**, and Burun is open source, so anyone can check what it does. Follow your own rules on getting consent to record.

</details>

<details><summary><strong>How much memory do I need?</strong></summary>

<br>

> At least 8 GB. Burun checks your computer during setup and picks the best transcription and notes models it can run well. With 16 GB or more, Burun can usually run a larger notes model that writes better notes.

</details>

<details><summary><strong>Can I turn an existing recording into notes?</strong></summary>

<br>

> Yes. Use **Upload a file** to add an MP3, M4A or WAV recording. Burun transcribes it on your computer and writes notes, the same as for a live meeting.

</details>

<details><summary><strong>Can I ask questions across all my meetings?</strong></summary>

<br>

> Yes. Use **Ask** to ask about one meeting, a folder, or all your meetings at once, for example "what did we decide about pricing?". Answers point to the meetings they came from, and everything runs on your computer.

</details>

<details><summary><strong>How accurate is it compared to cloud transcription?</strong></summary>

<br>

> Burun uses NVIDIA's Parakeet for English and 24 other European languages, and Whisper for every other language, so accuracy is close to cloud transcription. Computers too slow for Parakeet get a smaller Whisper model, which makes more mistakes, especially outside English. You can add names and words to a custom vocabulary so they're spelled right.

</details>

<details><summary><strong>How much does setup download?</strong></summary>

<br>

> It depends on your computer. Burun sets up transcription first, then downloads the notes models selected for your computer. Recording works once setup finishes, and notes and questions work offline once the notes model is in.

</details>

<details><summary><strong>How do I connect my assistant app?</strong></summary>

<br>

> In **Settings → AI apps**, turn on access, copy the helper command, and add it as a local MCP server in your assistant app. Access is off by default. The app can read your meetings (including their calendar details: the event, and attendees' names and emails), notes and transcripts. It can only make changes (filing, renaming, notes, recording) if you also turn on **Let AI apps make changes**, which is off by default. It may send what it reads to its own online model. Turn access off in Burun to stop further reads.

</details>

<details><summary><strong>Can other apps read my notes through MCP?</strong></summary>

<br>

> Access is off until you enable it in **Settings → AI apps**. Apps get read access to meetings (with their calendar event and attendees' names and emails), notes and transcripts, and can make changes only with the separate **Let AI apps make changes** switch, which is off by default. Mac and Linux use a socket in your profile folder with `0600` permissions, so only your user account can open it. Windows uses a named pipe with a new random name each launch, stored only in your profile folder. There is no per-app token, so any app running under your account can read while access is on. Settings shows connected apps by their self-reported names.

</details>

<details><summary><strong>Which AI models does Burun use?</strong></summary>

<br>

> Transcription uses Parakeet TDT 0.6B v3 (NVIDIA, CC BY 4.0) for the 25 languages it covers and Whisper for the rest, both through whisper.cpp; Whisper is large-v3-turbo or a smaller model depending on your computer. On supported Macs, Apple SpeechAnalyzer supplies live words while Parakeet or Whisper produces the saved transcript. After a meeting, the other side's speakers are told apart by voice with TitaNet Large (NVIDIA, CC BY 4.0) through sherpa-onnx and ONNX Runtime. Summaries and answers use a local open-weight model from the Gemma 4, gpt-oss or Qwen3 families, chosen for your hardware and run through llama.cpp. The app uses Electron and needs no account.

</details>

<details><summary><strong>Which languages does Burun support?</strong></summary>

<br>

> **Spoken language** is English only by default. For other languages, pick **Other language** in **Settings → Recording & notes → Language**, or from the **English** menu under a note before or during recording. It starts on **Auto**, which hears the language for you; if your meetings are all in one language, pick it from the list of 99 instead. A language you pick is never guessed, so no line comes out in a language that was misheard.
>
> On Auto, you and the other side of the call can each speak your own language, and Burun follows along when someone switches languages mid-meeting. Summaries follow the meeting’s main language, or the one you pick in **Settings → Summary language**. Answers in Ask follow your question’s language. Settings also offers 32 app languages.

</details>

<details><summary><strong>Which call apps does Burun work with?</strong></summary>

<br>

> You can record calls in any app because Burun captures your microphone and system audio. Call detection covers Zoom, Teams and Meet. On Mac, Burun can also read their speaker names with Accessibility permission, when the call app shows who is speaking.

</details>

<details><summary><strong>How does Burun know a call has started?</strong></summary>

<br>

> It checks which apps are using your microphone. For browser calls, it also checks the tab title or a nearby calendar event with a call link. This triggers an offer to record; recording starts only when you choose to.

</details>

<details><summary><strong>How do I connect my calendar?</strong></summary>

<br>

> On Mac, allow Calendar access in Settings. Burun reads the calendars already on your computer and lets you choose which ones to show. You do not sign into a calendar account in Burun.

</details>

## Support

- [Help](docs/README.md)
- [Report a bug](https://github.com/youbaidd/yougurt/issues)

## Development

- [Build and run locally](docs/building.md)
- [Contributing](CONTRIBUTING.md)

---

Burun is based on Yogurt, made by [Frigade](https://frigade.com). [MIT license](LICENSE).
