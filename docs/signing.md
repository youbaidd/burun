# Signing and notarizing the Mac downloads

With a paid Apple Developer account, the **Burun Mac build** workflow (`.github/workflows/burun-mac.yml`) signs both
Mac apps with your Developer ID and has Apple notarize them, so they open like any app without the "can't be checked"
warning. It needs five repository secrets. Without them it keeps building ad hoc copies.

Never paste these values into a chat, an issue or a file in the repository. They go only into GitHub's secrets, which
the workflow can use but nobody can read back.

## 1. Make a Developer ID Application certificate

Only the account holder of the developer team can create one.

1. On your Mac, open **Xcode → Settings → Accounts**, select your Apple Account, then your team, and click
   **Manage Certificates…**.
2. Click **+** and choose **Developer ID Application**.

(Or on the web: [developer.apple.com → Certificates](https://developer.apple.com/account/resources/certificates/list),
**+**, **Developer ID Application**, with a certificate signing request made in Keychain Access → Certificate
Assistant → Request a Certificate From a Certificate Authority.)

## 2. Export it as a .p12 file

1. Open **Keychain Access**, choose the **login** keychain and **My Certificates**.
2. Find **Developer ID Application: Your Name (TEAMID)**. Expand it to check that a private key is under it.
3. Right-click it → **Export…**, save as `burun-developer-id.p12`, and choose a strong password. You'll need it below.
4. In Terminal, copy the file as text:

   ```sh
   base64 -i ~/Desktop/burun-developer-id.p12 | pbcopy
   ```

## 3. Make an app-specific password

Apple needs it to notarize. At [account.apple.com](https://account.apple.com) → **Sign-In and Security** →
**App-Specific Passwords**, make one called `Burun notarization`.

## 4. Find your Team ID

[developer.apple.com/account](https://developer.apple.com/account) → **Membership details** → **Team ID** (10
characters, like `AB12CD34EF`).

## 5. Add the secrets on GitHub

On [github.com/youbaidd/burun](https://github.com/youbaidd/burun): **Settings → Secrets and variables → Actions → New
repository secret**, once for each:

| Name | Value |
|---|---|
| `MAC_CERT_P12_BASE64` | What step 2 copied (paste it) |
| `MAC_CERT_PASSWORD` | The .p12 file's password |
| `APPLE_ID` | Your Apple Account's email address |
| `APPLE_APP_SPECIFIC_PASSWORD` | The password from step 3 |
| `APPLE_TEAM_ID` | Your Team ID |

Then delete the .p12 file from your Desktop (the certificate stays in your keychain).

## 6. Build

**Actions → Burun Mac build → Run workflow.** Notarizing adds a few minutes to each build. The release notes say
"Signed with a Developer ID and notarized by Apple" when it worked; if a secret is missing, the run's summary says which.

A Developer ID certificate lasts five years. When you make a new one, update `MAC_CERT_P12_BASE64` and
`MAC_CERT_PASSWORD`.
