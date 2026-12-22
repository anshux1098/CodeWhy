# Agent Instructions

## CodeWhy Architectural Guardrails
- Before modifying existing files, call `codewhy_before_you_change` with the target file paths.
- If `risk_level` is `HIGH` or an `ACTIVE` decision / past revert applies, stop and warn the user with the cited PR/commit evidence and `who_to_ask` before editing.
- When explaining why code exists or finding owners, call `codewhy_ask_why` or `codewhy_who_to_ask` and cite the verified quotes.
