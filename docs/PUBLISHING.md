# Before publishing this repository

Nothing has been published: there is no git remote, and the GitHub Actions workflow has never run.

## Decisions only the owner can make
1. **Code licence.** There is no `LICENSE` file. Choose one (MIT or Apache-2.0 are common) and add it.
2. **The OpenDB data file.** `data/catalog/hardware.json` is an adaptation of BuildCores OpenDB data under CC BY-NC-SA 4.0.
   Publishing it publishes that data under the same non-commercial, share-alike terms; the credit text is in
   [NOTICE.md](../NOTICE.md). If you want a fully permissive repository, remove the file from the commit and let users
   regenerate it with `analytics/etl/opendb.py`.
3. **Author identity.** Commits use the placeholder `SecondLife Dev <dev@secondlife.invalid>`. Rewrite or keep it
   before pushing; no real name or email is in the history or the files (checked with `git grep`).
4. **Repository visibility and name.**

## Checked
- No secrets, tokens or private keys in tracked files; `.env` and Terraform state are ignored.
- No home paths or personal details in tracked files.
- Tracked size is about 17 MB, mostly `hardware.json` (8.8 MB), `docs/demo.webm` and screenshots.
- Data licences re-read at the pinned upstream commit on 2026-12-18 (`scripts/verify_data.py`).

## After pushing
Run the workflow once and fix whatever differs on GitHub's runners; until then CI is "configured, not executed".
