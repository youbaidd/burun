# Yogurt on an Intel Mac

This fork builds Yogurt for Intel Macs running macOS 14.4 or newer, such as a 2017 iMac on macOS 15 through
OpenCore Legacy Patcher. The upstream app is Apple silicon only.

## What is different on an Intel Mac

- **Speech runs on the processor.** whisper-server and parakeet-server are built without Metal, and the app treats
  the Mac like a PC without a graphics card.
- **The speed check runs.** At first setup Yogurt times Parakeet and the whisper models on your processor and keeps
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
records live and transcribes from the recording once the meeting ends. Saving restarts Yogurt, which downloads the
model first if it isn't there yet. You can't switch while recording.

The choice is stored in `~/Library/Application Support/Yogurt/settings.json` as `speechModel` (`auto` or a model id)
and `speechAfterMeeting`.

## Notes and answers with Claude

Writing notes, summaries, titles and Ask answers with the local model is the slow part on an Intel processor.
**Settings → Storage & backup → Models → Notes and answers → Claude (cloud)** has Claude write them instead.
Transcription and meaning search stay on the iMac; transcripts and notes are sent to Anthropic, and audio never is.

1. Create an API key at [console.anthropic.com](https://console.anthropic.com). This is a Claude Console account,
   billed per note and answer. A claude.ai Pro or Max subscription doesn't cover it.
2. Pick **Claude (cloud)**, paste the key, and press **Test**.
3. Press **Restart and switch**. You can't switch while recording.

| Model | Notes |
|---|---|
| Claude Opus 5.5 | The default: the best notes and answers. |
| Claude Sonnet 5.5 | Faster and about half the price. |
| Claude Haiku 5.5 | The fastest and cheapest. |

Changing the model or the key later takes effect without a restart. The key is sealed in the macOS keychain
(`claudeKey` in `settings.json`), or Yogurt uses `ANTHROPIC_API_KEY` if no key is saved. With Claude on, Ask
answers from the notes it finds instead of searching step by step with tools. If Claude declines a request,
Anthropic's server-side fallback retries it on another model before the note shows an error.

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
git clone https://github.com/YOUR-NAME/yogurt.git
cd yogurt
git checkout intel-mac
pnpm install --frozen-lockfile
pnpm -C app native    # Intel helpers: whisper-server and parakeet-server without Metal
pnpm dev              # try it from source first
```

To make an installer:

```sh
pnpm -C app build
pnpm -C app exec electron-builder --mac --x64 --config electron-builder.mac-intel.cjs
```

The installer is `app/dist/Yogurt-mac-intel-x64.dmg`. Because it isn't notarized, open the app the first time with
right-click → **Open**, or run `xattr -dr com.apple.quarantine /Applications/Yogurt.app`.

On an Apple silicon Mac you can build the Intel helpers with `YOGURT_MAC_ARCH=x64 pnpm -C app native`.

## Permissions

Allow **Microphone**, then **System Audio Recording Only** (System Settings → Privacy & Security → Screen & System
Audio Recording) when Yogurt asks. If the other side of a call is silent in the transcript, check that second
permission first. Call audio uses Core Audio process taps, which OpenCore Legacy Patcher has not been tested with here.
