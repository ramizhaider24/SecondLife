# SecondLife — working notes

Used-electronics valuation platform. Plan: PLAN.md. State: PROGRESS.md. Choices: DECISIONS.md.

## Rules
- $0 cost. No paid APIs/hosting. Nothing billable, no cloud applies.
- Never fabricate data, benchmarks or test results. Synthetic data is always labelled `DEMO`.
- Never scrape marketplaces or bypass robots.txt / access restrictions.
- All ports bind to 127.0.0.1.
- Don't weaken tests to make code pass.

## Environment
Host: macOS 14 x86_64, no JDK/Maven. Java, Python and infra run in Docker (`./sl`).
Docker Desktop VM: ~7.6 GB RAM. Don't prune or touch other projects' containers.
