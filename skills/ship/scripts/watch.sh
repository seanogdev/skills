#!/usr/bin/env bash
# Usage: watch.sh <pr-url> <until-epoch-seconds> [interval-seconds]
# Exits with one line when the PR changes: merged, closed, a check fails,
# a comment or review lands, the head moves, it starts or stops conflicting,
# or the deadline passes.
set -uo pipefail

url=${1:?pr url}
until=${2:?deadline in epoch seconds}
interval=${3:-60}

if [[ ! $url =~ ^https://[^/]+/([^/]+)/([^/]+)/pull/([0-9]+) ]]; then
  echo "error: not a pull request url: $url"
  exit 2
fi
owner=${BASH_REMATCH[1]}
repo=${BASH_REMATCH[2]}
number=${BASH_REMATCH[3]}

read -r -d '' query <<'GQL'
query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){
  state mergeable headRefOid
  comments{totalCount} reviews{totalCount}
  reviewThreads(first:100){nodes{comments{totalCount}}}
  commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{
    __typename
    ... on CheckRun{name conclusion}
    ... on StatusContext{context state}
  }}}}}}
}}}
GQL

read -r -d '' shape <<'JQ'
.data.repository.pullRequest
| [
    .state,
    .mergeable,
    .headRefOid,
    (.comments.totalCount + .reviews.totalCount + ([.reviewThreads.nodes[].comments.totalCount] | add // 0) | tostring),
    ([.commits.nodes[0].commit.statusCheckRollup.contexts.nodes[]?
      | select((.conclusion // .state) as $c
        | ["FAILURE","ERROR","TIMED_OUT","CANCELLED","ACTION_REQUIRED","STARTUP_FAILURE"] | index($c))
      | (.name // .context)] | unique | join(","))
  ]
| join("\t")
JQ

snapshot() {
  gh api graphql -f query="$query" -F o="$owner" -F r="$repo" -F n="$number" --jq "$shape"
}

names=(state mergeable head comments failing_checks)
baseline=""
failures=0

while :; do
  if (( $(date +%s) >= until )); then
    echo "deadline: the watch time is over"
    exit 0
  fi

  if ! current=$(snapshot 2>&1); then
    failures=$((failures + 1))
    if (( failures >= 10 )); then
      echo "error: gh failed 10 times in a row: $current"
      exit 1
    fi
    sleep "$interval"
    continue
  fi
  failures=0

  IFS=$'\t' read -r -a now <<<"$current"
  [[ ${now[0]} == MERGED ]] && { echo "merged"; exit 0; }
  [[ ${now[0]} == CLOSED ]] && { echo "closed"; exit 0; }

  if [[ -z $baseline ]]; then
    baseline=("${now[@]}")
  else
    [[ ${now[1]} == UNKNOWN ]] && now[1]=${baseline[1]}
    [[ ${baseline[1]} == UNKNOWN && ${now[1]} == MERGEABLE ]] && baseline[1]=MERGEABLE
    changed=()
    for i in "${!names[@]}"; do
      [[ ${now[$i]} != "${baseline[$i]}" ]] && changed+=("${names[$i]}: '${baseline[$i]}' -> '${now[$i]}'")
    done
    if (( ${#changed[@]} )); then
      printf 'changed: %s\n' "${changed[@]}"
      exit 0
    fi
  fi

  sleep "$interval"
done
