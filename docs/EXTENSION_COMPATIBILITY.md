# Before You Give compatibility and release evidence

## Version 0.3.0

December 12, 2026 · draft · AI-assisted

The toolbar groups ten questions by need, evidence and funding. Checking an item removes the corresponding prompt from a local list of open questions. An explicit copy action includes only those prompts in the current view, omitting the suggested title and manual query. If the browser cannot write to the clipboard, the popup selects the text for manual copying. Closing the popup clears the question state. The donation-page card now collapses, expands and explains what to look for. The toolbar can remove one specific host preference without first reading the list of hidden sites.

The manifest still uses only `activeTab` and `storage` with the four previous URL patterns. The 0.3.0 source digest is `2c7dc6d4449127869b16e41819fbbb5245f8d7e6d3f8823c6fc7f673de4b2430`. See [the release registry](../scripts/lib/extension-release-baselines.json) for all retained versions and [the package guide](extension-store-listing.md) for exact file sizes and hashes.

- `npm run check:extension` passed 32 modeled URL cases, 30 runtime groups, 20 independent package groups and three exact reproducible ZIPs. The new fixtures exercise topic mapping, filtered counts, clipboard success, failure and stale completion, card collapse, host isolation and failed restore. Copy tests use a simulated clipboard.
- On December 12, headless Chrome for Testing 153.0.8010.12 on macOS 26.7.1 arm64 loaded the extracted Chrome ZIP with SHA-256 `53f1e3290d938a048933832578cdf23409eeae9e166554a50b45826406491539` in a temporary profile. A browser route intercepted the supported fundraiser URL and served a local fictional form. Only those intercepted navigations and packaged assets were needed. The card mounted, collapsed, expanded and closed by keyboard. A seeded hide preference suppressed the card. Removing it in the popup and reloading restored the card while preserving another host’s preference. The fictional input stayed unchanged.
- The same browser opened the extension’s popup document directly. Topic selection, keyboard check and review controls, the two remaining prompts, transient state on reload, restore and horizontal fit passed at 320×600 in light mode and 360×500 in dark mode. The check also passed with the unpacked source. The temporary browser profiles and extracted package were removed.
- The native toolbar floating window, real clipboard writes, live donor sites, other browser releases, Edge, Firefox, mobile, private windows, frames and store acceptance remain unverified. The release manifest still marks overall installed-browser acceptance unverified. This release adds no store listing.

## Historical version 0.1.2

October 27, 2026 · draft · AI-assisted

The [public compatibility page](https://charitology.org/tools/browser-extension/compatibility/) is generated from the actual release manifest. The [contract](EXTENSION_COMPATIBILITY_PLAN.md) was committed as `e2cfdb5` before runtime changes. This release preserves `activeTab` and `storage`, four exact HTTPS match patterns, title-only explicit lookup and local host hide preferences. It adds no rating, donation handling, account, analytics or background worker.

## Behavior repaired

- A delayed title response cannot replace a manually edited query. Title cleanup is consistent; the 120-unit bound retains complete Unicode pairs and replaces lone title surrogates. Invalid manual Unicode and oversized manual input fail visibly.
- Failed tab creation preserves input and offers a direct local lookup link. An input change invalidates that old link; a late failure cannot offer the earlier query under newer text. Duplicate pending submissions are ignored.
- A failed hide save leaves a notice and Close control. Concurrent initialization rechecks the host after the asynchronous storage read, preventing duplicate cards.
- The popup retains a preferred width of 360 pixels and fits a 320-pixel document. This repaired overflow found in the actual HTML preview.

## Exact package contract

The release builder accepts only the two approved HTTPS origins (`charitology.org` and `theguysaccount.github.io`) plus a bounded ordinary base path. It rejects credentials, query/fragment, HTTP, unknown origins, code-bearing text, ambiguous path segments, symlinks, unexpected files and missing/duplicate settings before replacing generated artifacts. The setting is emitted as a serialized JavaScript string literal.

Ten allowlisted entries use a deterministic stored ZIP format. Validation checks every entry, UTF-8 path, CRC32, local/central fields, size, offset, directory and exact end record. An entry is capped at one MiB and an archive at two MiB. Packages contain no remote executable code or unbaked setting. Chrome omits Firefox-only fields; the Firefox and generic developer packages retain the declared engine/data-collection fields.

`public/downloads/extension-release.json` is generated with the version, site, source-file paths/bytes/hashes, a digest of that ordered list, three package bytes/hashes, declared patterns/engines and empty store listings. It contains no wall-clock release claim. `scripts/lib/extension-release-baselines.json` retains the observed 0.1.1 baseline and the candidate 0.1.2 baseline. The builder rejects source drift under a registered version before output writes. Canonical production packages also match pinned byte hashes; an approved alternate base path has different baked package hashes and is checked against its own reproducible output. The baseline is repository review policy and an integrity check, not a signed or independently reviewed release.

Run `npm run extension:zip`, then `npm run check:extension`. The check invokes the original package/privacy check, actual-entry-point matrix, independent package acceptance and exact metadata/version check. Python 3 standard-library `zipfile` and `binascii` supply the independent archive oracle; no PyPI package is required.

## Evidence and remaining acceptance

- Actual popup/content scripts: 32 modeled URL cases and 25 synthetic privacy/recovery groups passed. Fixtures are in `test-fixtures/extension/`; protected page-body/form/tab-URL and markup/network sinks throw if inspected or called.
- Independent package checks cover actual ZIPs, CRC/header/directory mutations, exact byte limits, malformed paths, failed-build sentinel preservation, alternate base path and two isolated reproducible builds. All 20 independent package groups passed. The final 448-page build/full check passed with 26,049 internal links/assets and none broken. Runtime [exact CI](https://github.com/theguysaccount/charitology/actions/runs/40474215699) passed for `760747a4557e650886791cf5b066e31f0ea793f1`, including 448 pages, the 32/25/20 extension suites, OS 244+69 actual PostgreSQL checks and mail 75+9 actual PostgreSQL checks. A copy/screenshot follow-up adds one checked link (26,049 total); [final-head CI](https://github.com/theguysaccount/charitology/actions/runs/40475119146) passed for `3a5ea8a150cbd00f93cd68153352202bf6c69716`. PR #16 merged as `d3af291cd91f6c49b6d8afebaa6c5443c03f50d7`; [Pages run 40475471468](https://github.com/theguysaccount/charitology/actions/runs/40475471468) succeeded. Public HTTPS checks matched three HTML routes and seven exact published files against the tested build. An actual Chrome read of the live compatibility page matched the version, source digest and all three package hashes without page warnings.
- Actual Chrome developer HTML preview passed 320/390 document widths without horizontal overflow (320/320;390/390 with preferred body 360), native Tab/checkbox Space, transient-count reload, literal fictional Unicode/markup text, missing-API/direct-link recovery and an ordinary clicked public lookup fragment prefill. No external registry was selected. A synthetic host loaded actual content.js with a minimal API shim: three visible questions, title reads zero before lookup and one after, failed-hide notice and Close removal. No fixture-origin warnings/errors were captured. This is not installed content-script or extension compatibility evidence. The [actual developer screenshot](../public/extension-store/popup-0.1.2-developer-preview.jpg) labels that boundary.
- Installed Chrome/Edge/Firefox, mobile, private mode, frame injection and store approval remain unverified. The declared Firefox minimums are not new device evidence. Store identity, submission and acceptance remain owner-controlled.

The matrix derives patterns from the manifest. Chromium implementation details for `/f` without a final slash and normal percent-decoding are explicitly modeled; they are not assumed Firefox evidence. Every path on the exact JustGiving/Every.org hosts matches, including informational/account pages. No fundraiser classifier or SPA reinjection listener exists. See [fixture references and limits](../test-fixtures/extension/README.md).

No live donation page, payment control, personal record or external registry submission is used by these checks. Earlier 0.1.1 screenshot/lint evidence remains historical; it cannot establish 0.1.2 installed-browser or store acceptance.

Runtime `760747a4557e650886791cf5b066e31f0ea793f1` pins the tested source and package bytes; [PR #16](https://github.com/theguysaccount/charitology/pull/16) is merged and published with the acceptance limits above. Browser fixture tabs/server were cleaned up. Native export-file proof from the separate research workflow remains a separate pending check.
