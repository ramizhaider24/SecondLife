# CacheErrors
The app keeps working without Valkey, about a quarter slower under load, and rate limiting fails open.
`docker compose up -d valkey`. Nothing needs rebuilding: the cache refills on read.
