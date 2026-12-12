#!/usr/bin/env node
// Read the unresolved inline threads (and resolved ones with a reviewer reply after mine) and unhidden review bodies and conversation comments on a PR,
// and whether it conflicts with its base (mergeable: MERGEABLE, CONFLICTING or UNKNOWN).
// base: the branch the PR merges into. checks: whether CI has reported on the PR yet.
// userVotes: 👍/👎 already on the feedback from this account. isBot: a GitHub App author.
// Usage: fetch.ts [PR]   (number, url or branch; defaults to the current branch's PR)

import { setTimeout } from 'node:timers/promises';

import { die as dieBase, DieError, errText, gh, ghField, prTarget, unseenReplyId } from './lib.ts';
import type { PrTarget } from './lib.ts';

const UNKNOWN_RETRIES = 10;
const UNKNOWN_WAIT_MS = 3000;

function die(message: string): never {
  return dieBase('fetch.ts', message);
}

interface Author {
  login: string;
  // eslint-disable-next-line no-underscore-dangle -- GraphQL's field name
  __typename: string;
}

interface Reacted {
  viewerHasReacted: boolean;
}

interface Voteable {
  id: string;
  url: string;
  body: string;
  author: Author | null;
  up: Reacted;
  down: Reacted;
}

interface ThreadComment extends Voteable {
  databaseId: number;
}

interface Page {
  hasPreviousPage: boolean;
}

interface Response {
  data: {
    viewer: { login: string };
    repository: {
      nameWithOwner: string;
      pullRequest: {
        number: number;
        url: string;
        state: string;
        mergeable: string;
        baseRefName: string;
        commits: { nodes: { commit: { statusCheckRollup: unknown } }[] };
        reviewThreads: {
          pageInfo: Page;
          nodes: ({
            id: string;
            isResolved: boolean;
            isOutdated: boolean;
            path: string;
            line: number | null;
            originalLine: number | null;
            comments: { totalCount: number; nodes: ThreadComment[] };
            tail: { nodes: ThreadComment[] };
          } | null)[];
        };
        reviews: { pageInfo: Page; nodes: (Voteable & { isMinimized: boolean })[] };
        comments: { pageInfo: Page; nodes: (Voteable & { isMinimized: boolean })[] };
      };
    };
  };
}

const QUERY = `
fragment C on PullRequestReviewComment {
  id databaseId url body
  author { login __typename }
  up: reactions(content:THUMBS_UP) { viewerHasReacted }
  down: reactions(content:THUMBS_DOWN) { viewerHasReacted }
}
query($owner:String!, $repo:String!, $number:Int!) {
  viewer { login }
  repository(owner:$owner, name:$repo) {
    nameWithOwner
    pullRequest(number:$number) {
      number url state mergeable baseRefName
      commits(last:10) { nodes { commit { statusCheckRollup { state } } } }
      reviewThreads(last:100) {
        pageInfo { hasPreviousPage }
        nodes { id isResolved isOutdated path line originalLine
                comments(first:20) { totalCount nodes { ...C } }
                tail: comments(last:5) { nodes { ...C } } }
      }
      reviews(last:100) { pageInfo { hasPreviousPage }
                          nodes { id url body isMinimized author { login __typename }
                                  up: reactions(content:THUMBS_UP) { viewerHasReacted }
                                  down: reactions(content:THUMBS_DOWN) { viewerHasReacted } } }
      comments(last:100) { pageInfo { hasPreviousPage }
                           nodes { id url body isMinimized author { login __typename }
                                   up: reactions(content:THUMBS_UP) { viewerHasReacted }
                                   down: reactions(content:THUMBS_DOWN) { viewerHasReacted } } }
    }
  }
}`;

function votes(comment: Voteable): string[] {
  return [comment.up.viewerHasReacted && 'THUMBS_UP', comment.down.viewerHasReacted && 'THUMBS_DOWN'].filter(
    Boolean,
  ) as string[];
}

function isBot(comment: Voteable): boolean {
  // eslint-disable-next-line no-underscore-dangle -- GraphQL's field name
  return comment.author?.__typename === 'Bot';
}

function feedback(comment: Voteable) {
  return {
    author: comment.author?.login,
    body: comment.body,
    id: comment.id,
    isBot: isBot(comment),
    url: comment.url,
    userVotes: votes(comment),
  };
}

async function read({ number, owner, repo }: PrTarget): Promise<Response['data']> {
  return (
    JSON.parse(
      await gh([
        'api',
        'graphql',
        ...ghField('owner', owner),
        ...ghField('repo', repo),
        '-F',
        `number=${number}`,
        '-f',
        `query=${QUERY}`,
      ]),
    ) as Response
  ).data;
}

async function lookUp(arg: string | undefined): Promise<PrTarget> {
  let url: string;
  try {
    url = await gh(
      arg ? ['pr', 'view', arg, '--json', 'url', '--jq', '.url'] : ['pr', 'view', '--json', 'url', '--jq', '.url'],
    );
  } catch (error) {
    die(
      arg
        ? `no PR for '${arg}': ${errText(error)}`
        : `no PR for this branch: ${errText(error)}. Pass a number, url or branch.`,
    );
  }
  const [owner, repo, , number] = url.split('/').slice(3);
  if (!owner || !repo || !number) die(`cannot read owner/repo/number out of ${url}`);
  return { number: Number(number), owner, repo };
}

function waiting(data: Response['data']): boolean {
  return data.repository.pullRequest.state === 'OPEN' && data.repository.pullRequest.mergeable === 'UNKNOWN';
}

// die() throws; this is the one place that turns it into the process exit a
// CLI entrypoint is allowed to make directly (unicorn/no-process-exit only
// flags exits buried inside library functions, not top-level script code).
try {
  // eslint-disable-next-line prefer-destructuring -- destructuring argv[2] needs two ignored slots, less readable than an index
  const arg = process.argv[2];
  if (arg === '-h' || arg === '--help') {
    console.log(
      "Read the unresolved threads (and resolved ones with a reviewer reply after mine), review bodies and conversation comments on a PR, and whether it conflicts with its base.\nUsage: fetch.ts [PR]   (number, url or branch; defaults to the current branch's PR)",
    );
    process.exit(0);
  }

  const target = prTarget(arg) ?? (await lookUp(arg));

  // REST does not expose thread resolution state, so all three sources come over GraphQL in one read.
  let data: Response['data'];
  try {
    data = await read(target);
  } catch (error) {
    die(`no PR for ${arg ? `'${arg}'` : 'this branch'}: ${errText(error)}`);
  }
  // GitHub answers UNKNOWN for a few seconds after a push while it computes mergeability, and always
  // for a merged or closed PR, so only an open one is worth waiting for.
  for (let i = 0; i < UNKNOWN_RETRIES && waiting(data); i += 1) {
    // eslint-disable-next-line no-await-in-loop -- polling: each wait gives GitHub time to compute mergeability
    await setTimeout(UNKNOWN_WAIT_MS);
    // eslint-disable-next-line no-await-in-loop -- polling: each read depends on the wait before it
    data = await read(target);
  }
  const { viewer, repository } = data;
  const pr = repository.pullRequest;

  // Not paged: last:N keeps the newest, so a dropped item is older. Warn, don't fail.
  if ([pr.reviewThreads, pr.reviews, pr.comments].some((connection) => connection.pageInfo.hasPreviousPage)) {
    console.error('fetch.ts: warning: more reviews, threads or comments exist than were fetched; some may be missing');
  }

  const threads = pr.reviewThreads.nodes.flatMap((thread) => {
    if (!thread) return [];
    const ids = new Set<string>();
    const comments = [...thread.comments.nodes, ...thread.tail.nodes].filter(
      (comment) => !ids.has(comment.id) && ids.add(comment.id),
    );
    const seenId = thread.isResolved
      ? unseenReplyId(
          viewer.login,
          comments.map((comment) => ({
            author: comment.author?.login,
            id: comment.id,
            reacted: comment.up.viewerHasReacted || comment.down.viewerHasReacted,
          })),
        )
      : undefined;
    if (thread.isResolved && !seenId) return [];
    const [first] = comments;
    return [
      {
        commentCount: thread.comments.totalCount,
        comments: comments.map((comment) => ({
          author: comment.author?.login,
          body: comment.body,
          databaseId: comment.databaseId,
          id: comment.id,
          url: comment.url,
        })),
        id: thread.id,
        isBot: isBot(first),
        isOutdated: thread.isOutdated,
        isResolved: thread.isResolved,
        line: thread.line ?? thread.originalLine,
        path: thread.path,
        seenId,
        userVotes: votes(first),
      },
    ];
  });

  const out = {
    base: pr.baseRefName,
    checks: pr.commits.nodes.some((node) => node.commit.statusCheckRollup !== null),
    conversation: pr.comments.nodes.filter((comment) => !comment.isMinimized).map((comment) => feedback(comment)),
    me: viewer.login,
    mergeable: pr.mergeable,
    number: pr.number,
    pr: pr.url,
    repo: repository.nameWithOwner,
    reviews: pr.reviews.nodes
      .filter((comment) => comment.body !== '' && !comment.isMinimized)
      .map((comment) => feedback(comment)),
    threads,
  };

  console.log(JSON.stringify(out, undefined, 2));
} catch (error) {
  if (!(error instanceof DieError)) throw error;
  console.error(error.message);
  process.exit(2);
}
