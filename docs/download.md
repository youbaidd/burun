# Opening a Burun download on a Mac

The Mac downloads on the [Releases page](https://github.com/youbaidd/burun/releases) are:

| File | For |
|---|---|
| `Burun-mac-intel-x64.dmg` | Intel Macs on macOS 14.4 or newer, including Macs on OpenCore Legacy Patcher |
| `Burun-mac-arm64.dmg` | Apple silicon Macs (M1 and newer) |

Not sure which you have? Apple menu → About This Mac: "Chip: Apple M…" is Apple silicon, "Processor: … Intel" is Intel.

Releases notarized by Apple open like any app. A release signed ad hoc says so in its notes, and the first time macOS
refuses to open it. To open it:

1. Open the .dmg and drag **Burun** into **Applications**.
2. Open Burun. When macOS says it can't check it, click **Done** (not Move to Trash).
3. Open **System Settings → Privacy & Security**, scroll down to "Burun was blocked…" and click **Open Anyway**, then
   confirm with your password.

If macOS says Burun "is damaged and can't be opened", that is the same check. Remove the download mark in Terminal,
then open it again:

```sh
xattr -dr com.apple.quarantine /Applications/Burun.app
```

Burun then asks for the microphone, call audio and calendar like any app. These copies don't update themselves: download
the newest release, or rebuild, to update.

On Windows and Linux, build Burun yourself: [Build and run locally](building.md). Those builds are x64 and run on AMD and
Intel processors alike.
