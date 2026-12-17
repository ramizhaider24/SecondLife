# ServiceDown
1. `docker compose ps -a` to find the stopped container; `docker compose logs <name> --tail 100`.
2. Out of memory (exit 137): raise its `mem_limit`, or stop the observability profile.
3. `./sl up`. Data is in named volumes and survives.
