# GitHub source snapshot

This repository starts from the current DATN source. Previous Git history is kept only in the original local repository because it contains historical credentials.

Local environment files, user uploads, database dumps, and local tooling are excluded. Legacy database connection literals use placeholders; application database and signing secrets must be supplied by environment variables. See `.env.example` and `README.md`. Do not commit your configured environment or private uploads.
