# Plan for checking migrations before a commit

Eglise checks the developer’s Supabase database on every ordinary `git commit` after hook installation. The commit can proceed when the database records every migration in Git’s proposed commit. Developers who want the same feedback before staging can use `git add-checked -- <paths>`. This document records the reviewed design and acceptance criteria. [Setup and daily use](local-migration-database.md)

## Implementation

1. **Establish the development target.** Replay the initial ten tracked SQL files in `apps/admin/supabase/migrations` on a fresh disposable Supabase instance before enabling the hook. Document how to start an Eglise development database and apply subsequent migrations with the Supabase CLI. Configure a named PostgreSQL service for the check with read access to the migration history. Keep credentials outside Git. Applying a migration remains an explicit developer action.

2. **Compare the proposed commit with migration history.** Derive the file list from the tree Git would commit using its active index. This includes older migrations even on a code-only commit and excludes `git add -N` placeholders. Read regular SQL filenames unambiguously with NUL-delimited Git output. Reject duplicate or malformed versions and keep numeric IDs as strings, including Eglise’s existing 12-digit IDs and CLI-generated 14-digit timestamps. Query `SELECT version FROM supabase_migrations.schema_migrations` once using `psql` with password prompting disabled and bounded connection and query timeouts.

   List every missing filename and the local apply command. An empty ledger means every expected version is pending. A missing target, failed connection or unreadable ledger produces a verification error and blocks the commit. Additional versions on the development database can come from another branch and still satisfy the check. Version membership cannot detect edited SQL under an existing ID. Keep published migrations immutable and give corrections a new version.

3. **Compose the commit hooks.** Add an explicit, repeatable per-clone installer. Discover the effective hooks directory before changing local Git settings. Run the current identity hook first, propagate its exit status, then run the migration check. Preserve other active hooks. Verify the database connection and hook composition before activation. Record the previous local configuration, including an unset value so Git can resume inheriting the global setting. Uninstall should restore it only while the installed configuration is still in place.

4. **Offer checked staging.** Git has no native hook before `git add`. For ordinary, noninteractive path arguments, preview the add in a temporary index based on the caller’s active index. Preserve the caller’s directory and pathspecs and suppress hook dispatch during the preview. Check that tree, then invoke native Git staging on success. This lets a developer stage a README while a separate migration is still being written. A failed check leaves the real index untouched. Recheck at commit time because files can change after the preview.

## Acceptance checks

Use an isolated Git repository and a disposable Supabase development database.

| Scenario                                                                                           | Expected outcome                                                                                                             |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Apply all ten migrations on a fresh Supabase instance using the actual CLI                         | The CLI records each expected version and a commit succeeds.                                                                 |
| The latest version or an older version is missing                                                  | Even a code-only commit stops and names the missing SQL file.                                                                |
| An empty readable ledger, missing configuration, unavailable database, or denied read              | An empty ledger lists pending files. Each setup or connection failure identifies the failed check and exits promptly.        |
| Duplicate version, malformed SQL filename, or a migration path staged as a symlink                 | The checker reports the offending paths before approving a commit.                                                           |
| Partial staging, intent-to-add, alternate index, `commit -a`, `commit --only`, or `commit --amend` | Each check sees the migration files in that particular commit.                                                               |
| Checked staging selects a new, unapplied migration                                                 | The wrapper stops before changing the real index. An unrelated untracked migration stays outside a README-only preview.      |
| Identity validation fails, installation runs twice, or the hook is uninstalled                     | The identity failure blocks the commit, reinstall runs each check once, and uninstall restores the prior hook configuration. |

The first release covers `git commit` in clones with the hook installed. Git permits bypass with `--no-verify`, and automatic merge commits use a separate `pre-merge-commit` hook. A subsequent required CI job could replay migrations on a disposable instance to cover merges independently of local hook installation. [Supabase migration history](https://supabase.com/docs/guides/deployment/database-migrations#how-migration-tracking-works) · [Git hook behavior](https://git-scm.com/docs/githooks#_pre_commit)
