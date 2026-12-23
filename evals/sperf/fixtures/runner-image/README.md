# ledger-service

Every CI job runs on a brand new machine that is destroyed when the job ends.
Nothing stays on its disk, so each job first downloads the runner image, then fetches our dependencies from the artifact store.
We maintain the runner image ourselves. Dependencies change several times a week.
