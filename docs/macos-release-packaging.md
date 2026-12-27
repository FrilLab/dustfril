# macOS release packaging

DustFril's macOS production bundle creates an application bundle and a DMG:

- `target/release/bundle/macos/DustFril.app`
- `target/release/bundle/dmg/DustFril_<version>_aarch64.dmg`

## DMG build failure on a local macOS session

The Tauri 2.11.2 bundler uses its generated `bundle_dmg.sh` script. The script
uses `hdiutil` to create and mount an interstitial image, then runs
`/usr/bin/osascript` to ask Finder to save the DMG window layout.

Run the normal build with verbose output when investigating a failure:

```sh
cd apps/tauri
npm run tauri build -- --verbose
```

If the output reaches `Running AppleScript to make Finder stuff pretty` and
then reports:

```text
execution error: Not authorized to send Apple events to Finder. (-1743)
Failed running AppleScript
```

the failure is macOS Automation/TCC permission for the process invoking
`osascript`. It is not an `hdiutil` failure, a stale mounted volume, a
filesystem permission failure, signing/notarization, or a DustFril icon/config
failure. The script ejects the interstitial image before returning the failure.

On a release workstation where Finder window positioning is required, grant
the invoking terminal/automation host permission to control Finder in System
Settings > Privacy & Security > Automation, then rerun the normal command.

## Headless or CI release workaround

For a headless/non-interactive macOS release environment, retain DMG generation
but skip only the Finder AppleScript decoration step:

```sh
cd apps/tauri
CI=true TAURI_BUNDLER_DMG_IGNORE_CI=false npm run tauri build -- --verbose
```

This still runs `hdiutil`, adds the Applications shortcut, copies the volume
icon, fixes permissions, ejects the interstitial image, and compresses the
final DMG. The resulting DMG does not contain Finder-saved icon positioning or
window cosmetics. Do not set `TAURI_BUNDLER_DMG_IGNORE_CI=true` in a headless
environment; that forces the Finder AppleScript and recreates the TCC failure.

After either build, verify the artifact before release:

```sh
hdiutil verify target/release/bundle/dmg/DustFril_<version>_aarch64.dmg
hdiutil attach -nobrowse -readonly target/release/bundle/dmg/DustFril_<version>_aarch64.dmg
```

Confirm that the mounted volume contains `DustFril.app`, an
`Applications` link to `/Applications`, and the expected volume icon. Detach
the volume with `hdiutil detach <device>` after verification.

## Signature

There is no Developer ID certificate yet, so releases are not notarized
([#161](https://github.com/FrilLab/dustfril/issues/161)). Do not describe them as signed
by a known developer.

`bundle.macOS.signingIdentity` in `tauri.conf.json` is `-`, an ad hoc signature over the
whole bundle. It proves nothing about who built it. Without it the bundle has no complete
signature, and macOS calls a download damaged, with no way to open it. With it, macOS says
that it cannot verify the application, and the user can allow it in **System Settings >
Privacy & Security**. `release.yml` checks the signature with `codesign --verify`.

When a certificate is available, give the Tauri bundler the identity and the notarization
credentials through secrets of the repository, and update the README files and the release
notes.

## Making a release

1. Set the version in the three `Cargo.toml` files, `Cargo.lock`, `package.json`,
   `package-lock.json`, and `tauri.conf.json`, and write `docs/releases/v<version>.md`.
   `release.yml` stops when they do not match the tag.
2. Merge that to `main`, wait for its checks, and push the tag `v<version>`.
3. `release.yml` runs the tests, builds the DMG for Apple Silicon (`aarch64`), and creates
   a **draft** release with the notes, the DMG, and its `.sha256` file. Nobody else sees
   the draft.
4. Download both files from the draft in a browser and test them as below.
5. Publish the draft, and mark it as the latest release.

Test what was downloaded, not only the local build:

1. Run `shasum -a 256 -c DustFril_<version>_aarch64.dmg.sha256`.
2. Run `hdiutil verify DustFril_<version>_aarch64.dmg` and mount it read-only.
3. Copy `DustFril.app` to `Applications` or a disposable test location, and open it the way
   the release notes describe.
4. In a disposable workspace fixture, analyze the workspace, perform one
   Trash cleanup, verify the activity history, and confirm unrelated files are
   unchanged.
5. Detach the DMG and confirm no release DMG remains mounted.
