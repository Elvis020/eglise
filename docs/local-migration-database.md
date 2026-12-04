# Local database for migration checks

Eglise uses a local Supabase PostgreSQL container for development migration checks. You need Docker, the Supabase CLI, `psql`, Node.js and OpenSSL. The project uses the Docker project ID `eglise-dev`, database port `56422` and shadow port `56420`. Clones using that project ID on the same Docker host share a database.

## First setup

Run these commands from the repository root with Docker running.

```sh
docker network create --driver bridge \
  --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 eglise-dev-loopback
supabase db start --workdir apps/admin --network-id eglise-dev-loopback
apps/admin/scripts/setup-local-migration-reader.sh
npm --prefix apps/admin run migrations:hooks:install
```

Create the network once. If it already exists, check its binding with `docker network inspect eglise-dev-loopback`. The dedicated network keeps the published port on localhost. Verify with `docker port supabase_db_eglise-dev 5432/tcp`. The expected output is `127.0.0.1:56422`. [Supabase local development](https://supabase.com/docs/guides/local-development)

The first database start applies the migrations in the working directory, including untracked SQL files. The reader setup grants access to the migration ledger and writes the named PostgreSQL service `eglise_dev` and its password under `apps/admin/supabase/.local/`. Git ignores this directory. Rerunning the setup checks the existing credentials. To reuse an existing reader from another checkout, set `PGSERVICEFILE` and `PGPASSFILE` to its service and password files before installation and checks.

## Daily use

| Task                                                   | Command from the repository root                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| Start the database again, preserving data              | `supabase db start --workdir apps/admin --network-id eglise-dev-loopback` |
| Apply reviewed pending SQL to the development database | `supabase --workdir apps/admin migration up --local`                      |
| Check every migration in the current Git index         | `npm --prefix apps/admin run migrations:check`                            |
| Check and stage a selected file                        | `git add-checked -- README.md`                                            |
| Restore the previous Git hooks and alias settings      | `npm --prefix apps/admin run migrations:hooks:uninstall`                  |
| Stop the database, preserving data                     | `supabase stop --workdir apps/admin`                                      |

An ordinary commit needs the development database to be running. The checker reports missing versions by filename. If an older migration is pending and the CLI flags its ordering, review its SQL against the migrations already applied before choosing `--include-all`.

After an intentional database reset that removes the reader role, remove the two stale files `apps/admin/supabase/.local/pg_service.conf` and `apps/admin/supabase/.local/pgpass`, then rerun the reader setup. When the role still exists, use its existing credentials.
