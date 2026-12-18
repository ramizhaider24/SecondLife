# Publication checklist

Nothing has been pushed or published. This records what was prepared and what is still the owner's call.

## Done
- **Licence:** MIT for the original source code (`LICENSE`); data and third-party material keep their own licences
  (`NOTICE.md`, `docs/DATA.md`). Package manifests declare MIT.
- **Restricted data removed:** the BuildCores OpenDB conversion (`data/catalog/hardware.json`, its quality report,
  and the 13 real parts in the old demo list) is gone from the working tree **and from all Git history** (rewritten
  with `git filter-branch` on a repository that had never been pushed; the old history is not recoverable from
  this repository). `.gitignore` blocks it. `scripts/verify_data.py` and the `data-and-licences` CI job fail if a
  restricted file is tracked or any tracked file carries OpenDB records.
- **Demo mode without restricted data:** a fresh clone builds and runs with Wikipedia, GCSurplus and invented
  DEMO parts. Verified from a clean `git clone` (see below).
- **Regeneration:** `./sl data [--with-opendb]` rebuilds the data from public sources.
- **History audit:** no secrets, keys, tokens, `.env` or state files, and no personal paths or addresses in any
  text file of any commit; all commits use one author identity (see below).
  Generated artifacts that had been committed (`reports/playwright`, earlier demo videos, before/after
  screenshot sets) were removed from history to keep the repository small.
- **GitHub Actions:** `ci.yml` passes `actionlint`; it passed on GitHub after the first push (2026-12-18).

## Prepared for publication
- **Copyright holder:** `LICENSE` names Ramiz Haider, 2026.
- **Author identity:** every commit is authored by Ramiz Haider using the GitHub-provided noreply address. The
  `Co-Authored-By: Claude` trailers are kept, and the README states that the code was written with Claude Code.
- **Repository name and Pages:** the repository is `SecondLife`. `.github/workflows/pages.yml` publishes the
  static showcase (`docs/index.html`, screenshots, video) with GitHub Pages; the source must be set to
  "GitHub Actions" in the repository settings.
- **Release:** the `v1.0.0` tag marks the published state.
- **Local backup:** bundles of the *pre-rewrite* history, which still contain the OpenDB file, exist outside the
  repository only to undo the rewrite. Never publish or share them; delete them once satisfied.

## Checks to repeat before pushing
```bash
python3 -I scripts/verify_data.py          # no restricted data tracked
git log --all --name-only --format= | sort -u | grep -i hardware   # expect nothing
git count-objects -vH                      # repository size
./sl test && ./sl up && ./sl e2e           # from a fresh clone
```
