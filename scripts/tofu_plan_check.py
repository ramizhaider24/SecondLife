"""Fails unless every planned change is only a re-formatting of the same JSON (stdin: `tofu show -json`)."""
import json
import sys


def same(before, after) -> bool:
    if before == after:
        return True
    try:
        return json.loads(before) == json.loads(after)
    except (TypeError, ValueError):
        return False


drift = []
for resource in json.load(sys.stdin).get("resource_changes", []):
    change = resource["change"]
    if change["actions"] == ["no-op"]:
        continue
    before, after = change.get("before") or {}, change.get("after") or {}
    differing = [k for k in set(before) | set(after) if not same(before.get(k), after.get(k))]
    if change["actions"] != ["update"] or differing:
        drift.append(f"{resource['address']}: {change['actions']} {differing}")
    else:
        print(f"note: {resource['address']} differs only in JSON whitespace (emulator read-back)")
if drift:
    sys.exit("drift: " + "; ".join(drift))
