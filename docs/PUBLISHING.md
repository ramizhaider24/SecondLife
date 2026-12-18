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
  text file of any commit; all commits use the placeholder author `SecondLife Dev <dev@secondlife.invalid>`.
  Generated artifacts that had been committed (`reports/playwright`, earlier demo videos, before/after
  screenshot sets) were removed from history to keep the repository small.
- **GitHub Actions:** `ci.yml` passes `actionlint`; it has not run on GitHub because there is no remote.

## Still the owner's decision
1. **Copyright holder.** `LICENSE` says "The SecondLife authors". Replace it with your name if you want it
   attributed.
2. **Author identity.** Commits use the placeholder author; rewrite it (`git filter-branch --env-filter`, or
   `git rebase --root --exec ...`) before pushing if you want your name on them.
3. **Visibility and host.** Create the repository, add the remote and push yourself. After the first push, watch
   the first CI run; the end-to-end job downloads Playwright browsers and builds every image.
4. **Local backup.** A bundle of the *pre-rewrite* history, which still contains the OpenDB file, was kept
   outside the repository only to be able to undo the rewrite. Do not publish or share it; delete it once you are
   satisfied.

## Checks to repeat before pushing
```bash
python3 -I scripts/verify_data.py          # no restricted data tracked
git log --all --name-only --format= | sort -u | grep -i hardware   # expect nothing
git count-objects -vH                      # repository size
./sl test && ./sl up && ./sl e2e           # from a fresh clone
```
