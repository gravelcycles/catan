# Remote import

Remote import is **off**. `fetchRemote` in `analyzer/core/providers.js` always refuses, and the page's security policy blocks network requests. A test covers this.

The handoff says Colonist offers no public API for game moves and restricts scraping. Those terms were not rechecked in this build. Recheck them before any change here.

## Before turning it on

1. Written permission from a source that supplies moves, not only results.
2. Agreed scopes, retention, deletion and revocation.
3. Sign-in through the provider. Never collect a password.
4. A new adapter that returns the same normalized project as a local file.
5. Contract tests on sample files the provider allows you to keep.
6. A clear prompt before any request, and local use unchanged when declined.
