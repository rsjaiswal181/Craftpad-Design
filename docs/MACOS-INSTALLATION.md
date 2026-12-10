# macOS Installation & Verification Guide (Open-Source Build)

> **Important Signing Disclosure:**
> This open-source macOS build is distributed without an Apple Developer ID signature and Apple notarization. macOS may display a security warning on first launch. Follow our official installation instructions and download only from this repository.

---

## 1. Supported Systems & Architectures

| Attribute | Value |
| :--- | :--- |
| **Application Name** | `craftPadDesign` |
| **macOS Bundle ID** | `com.craftpad.design` |
| **Minimum macOS** | macOS 13.0 (Ventura) or newer |
| **Architectures** | Universal Binary (`arm64` Apple Silicon & `x86_64` Intel) |
| **Distribution Formats** | `craftPadDesign-macOS.dmg` (Disk Image) and `craftPadDesign-macOS.zip` (App Archive, generated in release workflow builds) |

---

## 2. Download Only From the Official Source

Always verify you are downloading from the official GitHub repository and release page:

- **Official Repository:** `https://github.com/rsjaiswal181/Craftpad-Design`
- **Official Releases Page:** `https://github.com/rsjaiswal181/Craftpad-Design/releases`
- **Latest Release (`v1.2.2`):**
  - macOS Universal DMG: [`craftPadDesign-macOS.dmg`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.dmg)
  - macOS Universal ZIP: [`craftPadDesign-macOS.zip`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.zip)
  - SHA-256 Checksums: [`SHA256SUMS-macOS.txt`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/SHA256SUMS-macOS.txt) ([DMG `.sha256`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.dmg.sha256) · [ZIP `.sha256`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.zip.sha256))
  - Source Code Archive: [`v1.2.2.tar.gz`](https://github.com/rsjaiswal181/Craftpad-Design/archive/refs/tags/v1.2.2.tar.gz)

---

## 3. Verify the SHA-256 Checksum Before Installing

Before opening a downloaded file, confirm its cryptographic SHA-256 hash matches the hash published in the GitHub Release notes or checksum file:

```bash
# Option A: If you downloaded the checksum file (e.g. SHA256SUMS-macOS.txt or *.sha256)
shasum -a 256 -c craftPadDesign-macOS.dmg.sha256

# Option B: Compute the hash manually and compare with the GitHub Release notes
shasum -a 256 craftPadDesign-macOS.dmg
```

If the output does not match the official release hash character-for-character, **delete the file immediately** and do not open it.

---

## 4. Install Into Applications

### From DMG (`craftPadDesign-macOS.dmg`)
1. Double-click `craftPadDesign-macOS.dmg` to mount the disk image.
2. Drag **`craftPadDesign.app`** onto the **`Applications`** folder icon inside the DMG window.
3. Eject the `craftPadDesign` disk image from Finder.

### From ZIP (`craftPadDesign-macOS.zip`, when attached)
1. Double-click `craftPadDesign-macOS.zip` in Finder to extract **`craftPadDesign.app`**.
2. Drag **`craftPadDesign.app`** into your **`/Applications`** folder.

---

## 5. Why macOS Shows a Security Warning (And How Signing Works)

Apple distinguishes three levels of macOS app packaging:

| Packaging Type | Apple Developer Account Needed? | What It Provides | macOS Gatekeeper Behavior on Downloaded Files |
| :--- | :--- | :--- | :--- |
| **Unsigned** | No | No code signature | Crashes on Apple Silicon (`arm64`) under mandatory execution code-signing rules |
| **Ad-hoc signed** *(craftPadDesign)* | **No (Free)** | Local SHA-256 code directory seal + ASAR integrity hash so Apple Silicon runs natively | Browser downloads carry `com.apple.quarantine`, triggering an unidentified-developer prompt once until approved |
| **Developer ID + Notarized** | Yes (\$99/year paid) | Signed by Apple Developer ID & scanned by Apple notary servers | Launches without Gatekeeper prompts |

Because **craftPadDesign** is an open-source project without a paid Apple Developer Program membership, releases are **ad-hoc signed** and **not notarized by Apple**.

---

## 6. First-Launch Approval Workflow

We **never** recommend disabling macOS Gatekeeper globally (`spctl --master-disable` or equivalent) or running unverified third-party Terminal commands. Use macOS's built-in per-app approval flow:

### macOS 15 (Sequoia) and Newer
Apple removed the legacy Finder Control-click Gatekeeper shortcut on macOS 15+. If you see **“craftPadDesign” Not Opened**:

1. Click **Done** *(do **not** click Move to Bin)*.
2. Open **System Settings → Privacy & Security**.
3. Scroll down to the **Security** section — look for *"craftPadDesign was blocked to protect your Mac."*
4. Click **Open Anyway** and confirm with your Mac password or Touch ID.
5. Wait until startup completes. Subsequent launches open normally without prompts.

### macOS 13 (Ventura) & macOS 14 (Sonoma)
When available on earlier supported macOS versions:
1. Open **`/Applications`** in Finder.
2. **Control-click** (or right-click) **`craftPadDesign.app`** and select **Open**.
3. Click **Open** in the confirmation dialog *(or use **System Settings → Privacy & Security → Open Anyway** if prompted)*.

> **macOS Keychain Note:** `EnableCookieEncryption` is intentionally disabled in `craftPadDesign` on macOS, so first launch does **not** ask for a macOS Keychain password.

---

## 7. Verify Official Origin & Report Suspicious Behavior

- Always confirm your browser address bar points to `https://github.com/rsjaiswal181/Craftpad-Design`.
- Inspect the app bundle identifier in Finder (**Get Info** or Terminal `defaults read /Applications/craftPadDesign.app/Contents/Info CFBundleIdentifier`) — it must be **`com.craftpad.design`**.
- To report suspicious release artifacts, broken packages, or security issues, please follow our [Security Policy](../SECURITY.md) or open an issue at [GitHub Issues](https://github.com/rsjaiswal181/Craftpad-Design/issues).
