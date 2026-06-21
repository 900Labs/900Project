#!/bin/zsh
set -euo pipefail

if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI is required" >&2
  exit 1
fi

if ! command -v ruby >/dev/null 2>&1; then
  echo "ruby is required" >&2
  exit 1
fi

poll_seconds="${MERGE_GUARD_POLL_SECONDS:-10}"
pr_ref="${1:-}"

if [[ "${pr_ref}" == "--help" || "${pr_ref}" == "-h" ]]; then
  cat <<'EOF'
Usage: ./scripts/merge-sprint-pr.sh [pr-number-or-url]

Waits for the pull request checks to go green, squash-merges the PR, and then
watches the specific post-merge main-branch CI run for the merge commit.

If no PR reference is provided, the current branch's PR is used.
EOF
  exit 0
fi

if [[ -z "${pr_ref}" ]]; then
  pr_ref="$(gh pr view --json number --jq .number)"
fi

pr_check_state() {
  gh pr view "${1}" --json statusCheckRollup | ruby -rjson -e '
    payload = JSON.parse(STDIN.read)
    rollup = payload["statusCheckRollup"] || []

    if rollup.empty?
      puts "pending"
      exit 0
    end

    pending = false
    failed = false

    rollup.each do |item|
      status = item["status"]
      conclusion = item["conclusion"]
      state = item["state"]

      if status && status != "COMPLETED"
        pending = true
        next
      end

      if state
        case state
        when "PENDING", "EXPECTED"
          pending = true
        when "SUCCESS"
          next
        else
          failed = true
        end
        next
      end

      next if ["SUCCESS", "SKIPPED", "NEUTRAL"].include?(conclusion)

      failed = true
    end

    if pending
      puts "pending"
    elsif failed
      puts "failed"
    else
      puts "passed"
    end
  '
}

pr_state="$(gh pr view "${pr_ref}" --json state --jq .state)"

if [[ "${pr_state}" == "CLOSED" ]]; then
  echo "PR ${pr_ref} is closed and not merged" >&2
  exit 1
fi

if [[ "${pr_state}" == "OPEN" ]]; then
  echo "==> Waiting for PR ${pr_ref} checks to complete"
  while true; do
    case "$(pr_check_state "${pr_ref}")" in
      passed)
        gh pr checks "${pr_ref}"
        break
        ;;
      pending)
        gh pr checks "${pr_ref}" || true
        echo "Checks still pending for PR ${pr_ref}; retrying in ${poll_seconds}s"
        sleep "${poll_seconds}"
        continue
        ;;
      failed)
        gh pr checks "${pr_ref}" || true
        echo "PR ${pr_ref} checks failed" >&2
        exit 1
        ;;
      *)
        echo "Could not determine check state for PR ${pr_ref}" >&2
        exit 1
        ;;
    esac
  done

  echo "==> Squash-merging PR ${pr_ref}"
  gh pr merge "${pr_ref}" --squash --delete-branch
fi

merge_sha="$(gh pr view "${pr_ref}" --json mergeCommit --jq .mergeCommit.oid)"

if [[ -z "${merge_sha}" || "${merge_sha}" == "null" ]]; then
  echo "Could not determine merge commit for PR ${pr_ref}" >&2
  exit 1
fi

echo "==> Waiting for post-merge main CI run for ${merge_sha}"

run_id=""
while [[ -z "${run_id}" ]]; do
  run_id="$(
    gh run list \
      --limit 20 \
      --branch main \
      --json databaseId,headSha,workflowName \
      | ruby -rjson -e '
          runs = JSON.parse(STDIN.read)
          sha = ARGV[0]
          match = runs.find { |run| run["headSha"] == sha && run["workflowName"] == "CI" }
          puts(match ? match["databaseId"] : "")
        ' "${merge_sha}"
  )"

  if [[ -z "${run_id}" ]]; then
    echo "Main CI run for ${merge_sha} is not visible yet; retrying in ${poll_seconds}s"
    sleep "${poll_seconds}"
  fi
done

echo "==> Watching main CI run ${run_id}"
gh run watch "${run_id}" --exit-status
