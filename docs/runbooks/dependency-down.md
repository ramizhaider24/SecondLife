# ApiServerErrors / dependency unavailable
The API answers 503 when DynamoDB, the queue or object storage is unreachable. `docker compose ps -a`, then
`docker compose up -d`. Jobs already accepted are kept in the database and re-sent by the sweeper.
