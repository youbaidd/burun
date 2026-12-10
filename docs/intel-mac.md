# Burun on an Intel Mac

This fork builds Burun for Intel Macs running macOS 14.4 or newer, such as a 2017 iMac on macOS 15 through
OpenCore Legacy Patcher. The upstream app is Apple silicon only.

## What is different on an Intel Mac

- **Speech runs on the processor.** whisper-server and parakeet-server are built without Metal, and the app treats
  the Mac like a PC without a graphics card.
- **The speed check runs.** At first setup Burun times Parakeet and the whisper models on your processor and keeps
  the best one that keeps up live, as it does on Windows and Linux. Turbo is never picked automatically here, because
  it is too slow on a processor. You can still pick it yourself (below).
- **No automatic updates.** The upstream update feed only has the Apple silicon build, which would replace this one.
  Rebuild from the fork to update.
- **Ad hoc signed.** Without an Apple Developer ID the app is signed ad hoc, so macOS can remember its microphone and
  call audio permissions. A rebuild may ask for them again.

## Choosing the transcription model

**Settings → Storage & backup → Models → Transcription model** offers:

| Choice | Notes |
|---|---|
| Automatic | Setup's own pick: the speed check on an Intel Mac. |
| Parakeet TDT 0.6B v3 | The most accurate for English and 24 European languages. Used even if the speed check judged it too slow. Always live. |
| Whisper large-v3-turbo | The most accurate whisper, every language. On a processor, turn on **Transcribe after the meeting**. |
| Whisper small | Every language; usually keeps up live on a processor. |
| Whisper base, tiny | Faster and less accurate, especially outside English. |

Picking a whisper model turns off Parakeet and uses that whisper for every language. **Transcribe after the meeting**
records live and transcribes from the recording once the meeting ends. Saving restarts Burun, which downloads the
model first if it isn't there yet. You can't switch while recording.

The choice is stored in `~/Library/Application Support/Burun/settings.json` as `speechModel` (`auto` or a model id)
and `speechAfterMeeting`.

## Notes and answers with an AI provider

Writing notes, summaries, titles and Ask answers with the local model is the slow part on an Intel processor.
**Settings → Storage & backup → Models → Notes and answers → AI provider** has Claude, OpenRouter, Groq, Ollama or
another provider write them instead, and **Transcription → AI provider** sends the audio to OpenRouter, Groq or OpenAI
to transcribe. See [AI providers](ai-providers.md).

## Build it on the iMac

You need the Xcode Command Line Tools, CMake, Node.js 24 and pnpm 10.7.0. Homebrew no longer supports Intel Macs (it
builds everything from source), so use the official installers instead:

- **Xcode Command Line Tools:** `xcode-select --install`
- **CMake:** if `cmake --version` prints nothing, install the macOS .dmg from [cmake.org](https://cmake.org/download/)
  (it runs on Intel), then run `sudo "/Applications/CMake.app/Contents/bin/cmake-gui" --install` to put `cmake` on your path.
- **Node.js 24:** the macOS x64 .pkg installer from [nodejs.org](https://nodejs.org/en/download) (choose v24 LTS).
- **pnpm:** `npm install -g pnpm@10.7.0` (with `sudo` in front if it says permission denied).

Then build from your fork:

```sh
git clone https://github.com/youbaidd/yougurt.git burun
cd burun
git checkout burun
pnpm install --frozen-lockfile
pnpm -C app native    # Intel helpers: whisper-server and parakeet-server without Metal
pnpm dev              # try it from source first
```

To make an installer:

```sh
pnpm -C app build
pnpm -C app exec electron-builder --mac --x64 --config electron-builder.mac-intel.cjs
```

The installer is `app/dist/Burun-mac-intel-x64.dmg`. Because it isn't notarized, open the app the first time with
right-click → **Open**, or run `xattr -dr com.apple.quarantine /Applications/Burun.app`.

### Coming from a build called Yogurt

Burun is the same app under a new name, so the Mac treats it as a new one:

- Quit Yogurt and drag **Yogurt** from Applications to the Bin before you install Burun.
- The first time Burun opens it moves your meetings, notes, settings and models from
  `~/Library/Application Support/Yogurt` to `~/Library/Application Support/Burun`.
- Allow the microphone, call audio and calendar again when it asks.
- API keys can't come along (the Mac's keychain keeps them under the old name): Settings shows the provider as
  **Not in use: the API key is missing.** until you enter the key again in Settings → Storage & backup → Models.

On an Apple silicon Mac you can build the Intel helpers with `YOGURT_MAC_ARCH=x64 pnpm -C app native`.

## Permissions

Allow **Microphone**, then **System Audio Recording Only** (System Settings → Privacy & Security → Screen & System
Audio Recording) when Burun asks. If the other side of a call is silent in the transcript, check that second
permission first. Call audio uses Core Audio process taps, which OpenCore Legacy Patcher has not been tested with here.
