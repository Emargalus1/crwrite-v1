# CRWrite security and UI compatibility review

Status: experimental, not approved for deployment or physical CNC operation.

## Evidence and outstanding release blockers

- Revision 7 backend compilation passed on Windows x86 (run 46693766005). This does not establish runtime compatibility or secure operation.
- UI package.json pins Electron 5 and webpack 4; the root manifest separately references Electron 4. Both Electron generations are obsolete. Select a supported Electron release with a verified Windows architecture and migrate the direct V8 native addon against the exact runtime ABI. Node 10 headers used by the backend check are not evidence of compatibility with a modern Electron runtime.
- UI/src/index.js enables renderer nodeIntegration. Inventory all renderer Node and Electron APIs, replace with narrow validated IPC/preload APIs, enforce context isolation and navigation restrictions, and test before launch.
- UI/package.json disables Windows update signature verification. Updater code can download/install updates, even though its startup call is commented. Require verified signing and an approved update source or disable the update feature by design pending trusted signing infrastructure.
- Crash handling attempts automatic support submission including logs; review consent and sensitive data handling.
- Revision 7 adds TLS peer and hostname verification in FileDownloader and RestClient and removes raw request/response logging. Verify Windows trust roots and negative TLS tests; audit HTTP response handling, download integrity and firmware authenticity before enabling use.
- Run dependency audits against locked direct and transitive packages, remediate rather than suppress findings, and verify reproducible build provenance.
- No installer creation or distribution; no execution of unapproved application binaries, physical machine connection or motion. School IT approval and supervised offline/physical safety verification are separate gates.

## Revision 8 diagnostic

A read-only-permission CI job audits the UI lockfile on modern Node, then checks locked dependency installation with lifecycle scripts disabled only if the audit passes. It does not execute Electron or publish artifacts. A failed audit is an intentional security gate, not a successful UI compile. Build/UI migration and full security tests remain open.
