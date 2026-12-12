#!/usr/bin/env node
// Read what a review of a PR needs: the PR, every review, thread and comment on it, the PRs and
// issues it links or is linked from, the author's merged-PR count, and my last review of it.
// Usage: fetch.ts [PR]   (number, url or branch; defaults to the current branch's PR)

import { die as dieBase, DieError, errText, gh, ghField, lastReview, prTarget, refsIn, uniqueRefs } from './lib.ts';
import type { PrTarget, Ref, Review } from './lib.ts';

const MAX_RELATED = 15;

function die(message: string): never {
  return dieBase('fetch.ts', message);
}

interface Node {
  author: { login: string } | null;
  body: string;
  url: string;
}

interface Page {
  hasPreviousPage: boolean;
}

interface Thread {
  path: string;
  line: number | null;
  originalLine: number | null;
  isResolved: boolean;
  isOutdated: boolean;
  comments: { nodes: Node[] };
}

interface ReviewNode extends Node {
  state: string;
  submittedAt: string | null;
  commit: { oid: string } | null;
}

interface Pull {
  number: number;
  url: string;
  title: string;
  body: string;
  state: string;
  isDraft: boolean;
  author: { login: string } | null;
  baseRefName: string;
  baseRefOid: string;
  headRefName: string;
  headRefOid: string;
  closingIssuesReferences: { nodes: { number: number; repository: { nameWithOwner: string } }[] };
  timelineItems: { nodes: { source?: { number?: number; repository?: { nameWithOwner: string } } }[] };
  commits: { nodes: { commit: { message: string } }[] };
  reviewThreads: { pageInfo: Page; nodes: Thread[] };
  reviews: { pageInfo: Page; nodes: ReviewNode[] };
  comments: { pageInfo: Page; nodes: Node[] };
}

const PR_FIELDS = `
  number url title body state author { login }
  comments(last:100) { pageInfo { hasPreviousPage } nodes { author { login } body url } }`;

const QUERY = `
query($owner:String!, $repo:String!, $number:Int!) {
  viewer { login }
  repository(owner:$owner, name:$repo) {
    nameWithOwner
    pullRequest(number:$number) {
      ${PR_FIELDS}
      isDraft baseRefName baseRefOid headRefName headRefOid
      closingIssuesReferences(first:20) { nodes { number repository { nameWithOwner } } }
      timelineItems(itemTypes:[CROSS_REFERENCED_EVENT], last:50) {
        nodes { ... on CrossReferencedEvent { source {
          ... on PullRequest { number repository { nameWithOwner } }
          ... on Issue { number repository { nameWithOwner } } } } }
      }
      commits(last:100) { nodes { commit { message } } }
      reviewThreads(last:100) {
        pageInfo { hasPreviousPage }
        nodes { path line originalLine isResolved isOutdated
                comments(first:50) { nodes { author { login } body url } } }
      }
      reviews(last:100) {
        pageInfo { hasPreviousPage }
        nodes { author { login } body url state submittedAt commit { oid } }
      }
    }
  }
}`;

const RELATED_QUERY = `
query($owner:String!, $repo:String!, $number:Int!) {
  repository(owner:$owner, name:$repo) {
    issueOrPullRequest(number:$number) {
      __typename
      ... on Issue { ${PR_FIELDS} }
      ... on PullRequest {
        ${PR_FIELDS}
        reviews(last:50) { nodes { author { login } body state } }
        reviewThreads(last:100) { nodes { path line originalLine isResolved
                                          comments(first:50) { nodes { author { login } body url } } } }
      }
    }
  }
}`;

async function graphql<T>(query: string, vars: Record<string, string | number>): Promise<T> {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [k, v] of Object.entries(vars))
    args.push(...(typeof v === 'number' ? ['-F', `${k}=${v}`] : ghField(k, v)));
  return (JSON.parse(await gh(args)) as { data: T }).data;
}

async function lookUp(arg: string | undefined): Promise<PrTarget> {
  let url: string;
  try {
    url = await gh(['pr', 'view', ...(arg ? [arg] : []), '--json', 'url', '--jq', '.url']);
  } catch (error) {
    die(arg ? `no PR for '${arg}': ${errText(error)}` : `no PR for this branch: ${errText(error)}`);
  }
  const [owner, repo, , number] = url.split('/').slice(3);
  if (!owner || !repo || !number) die(`cannot read owner/repo/number out of ${url}`);
  return { number: Number(number), owner, repo };
}

function toComment(comment: Node) {
  return { author: comment.author?.login, body: comment.body, url: comment.url };
}

function toThread(thread: Thread) {
  return {
    comments: thread.comments.nodes.map((comment) => toComment(comment)),
    isOutdated: thread.isOutdated,
    isResolved: thread.isResolved,
    line: thread.line ?? thread.originalLine,
    path: thread.path,
  };
}

async function related(ref: Ref) {
  const [owner, name] = ref.repo.split('/');
  try {
    const data = await graphql<{ repository: { issueOrPullRequest: (Pull & { __typename: string }) | null } }>(
      RELATED_QUERY,
      { number: ref.number, owner, repo: name },
    );
    const item = data.repository.issueOrPullRequest;
    if (!item) return { error: 'not found', ...ref };
    return {
      author: item.author?.login,
      body: item.body,
      comments: item.comments.nodes.map((comment) => toComment(comment)),
      // eslint-disable-next-line no-underscore-dangle -- GraphQL's field name
      kind: item.__typename === 'PullRequest' ? 'pr' : 'issue',
      number: item.number,
      repo: ref.repo,
      state: item.state,
      title: item.title,
      url: item.url,
      ...('reviews' in item
        ? {
            reviews: item.reviews.nodes
              .filter((review) => review.body !== '')
              .map((review) => ({ author: review.author?.login, body: review.body, state: review.state })),
            threads: item.reviewThreads.nodes.map((thread) => toThread(thread)),
          }
        : {}),
    };
  } catch (error) {
    return { error: errText(error), ...ref };
  }
}

async function mergedCount(repo: string, login: string | undefined): Promise<number | undefined> {
  if (!login) return undefined;
  try {
    const data = await graphql<{ search: { issueCount: number } }>(
      'query($q:String!) { search(query:$q, type:ISSUE, first:0) { issueCount } }',
      { q: `repo:${repo} is:pr is:merged author:${login}` },
    );
    return data.search.issueCount;
  } catch {
    return undefined;
  }
}

try {
  // eslint-disable-next-line prefer-destructuring -- destructuring argv[2] needs two ignored slots
  const arg = process.argv[2];
  if (arg === '-h' || arg === '--help') {
    console.log(
      "Read a PR with its reviews, threads, comments, linked PRs and issues, and my last review of it.\nUsage: fetch.ts [PR]   (number, url or branch; defaults to the current branch's PR)",
    );
    process.exit(0);
  }

  const target = prTarget(arg) ?? (await lookUp(arg));

  let data: { viewer: { login: string }; repository: { nameWithOwner: string; pullRequest: Pull } };
  try {
    data = await graphql(QUERY, { ...target });
  } catch (error) {
    die(`no PR for ${arg ? `'${arg}'` : 'this branch'}: ${errText(error)}`);
  }
  const { viewer, repository } = data;
  const pr = repository.pullRequest;
  const self = repository.nameWithOwner;

  if ([pr.reviewThreads, pr.reviews, pr.comments].some((connection) => connection.pageInfo.hasPreviousPage)) {
    console.error(
      'fetch.ts: warning: more reviews, threads or comments exist than were fetched; the oldest are missing',
    );
  }

  const reviews: Review[] = pr.reviews.nodes.map((review) => ({
    ...toComment(review),
    commit: review.commit?.oid,
    state: review.state,
    submittedAt: review.submittedAt ?? undefined,
  }));

  const texts = [
    pr.body,
    ...pr.comments.nodes.map((comment) => comment.body),
    ...pr.commits.nodes.map((commit) => commit.commit.message),
  ];
  const linked = [
    ...pr.closingIssuesReferences.nodes.map((issue) => ({
      number: issue.number,
      repo: issue.repository.nameWithOwner,
    })),
    ...pr.timelineItems.nodes.flatMap((event) =>
      event.source?.number && event.source.repository
        ? [{ number: event.source.number, repo: event.source.repository.nameWithOwner }]
        : [],
    ),
    ...texts.flatMap((text) => refsIn(text, self)),
  ];
  const refs = uniqueRefs(linked).filter(
    (ref) => ref.number !== pr.number || ref.repo.toLowerCase() !== self.toLowerCase(),
  );
  if (refs.length > MAX_RELATED) {
    console.error(`fetch.ts: warning: ${refs.length} linked PRs and issues; read the first ${MAX_RELATED}`);
  }

  const author = pr.author?.login;
  const [relatedItems, authorMergedPRs] = await Promise.all([
    Promise.all(refs.slice(0, MAX_RELATED).map(async (ref) => related(ref))),
    mergedCount(self, author),
  ]);

  const out = {
    author,
    authorMergedPRs,
    base: pr.baseRefName,
    baseOid: pr.baseRefOid,
    body: pr.body,
    conversation: pr.comments.nodes.map((comment) => toComment(comment)),
    head: pr.headRefName,
    headOid: pr.headRefOid,
    isDraft: pr.isDraft,
    lastReview: lastReview(reviews, viewer.login) ?? null,
    me: viewer.login,
    mine: author === viewer.login,
    number: pr.number,
    related: relatedItems,
    repo: self,
    reviews: reviews.filter((review) => review.state !== 'PENDING'),
    state: pr.state,
    threads: pr.reviewThreads.nodes.map((thread) => toThread(thread)),
    title: pr.title,
    url: pr.url,
  };

  console.log(JSON.stringify(out, undefined, 2));
} catch (error) {
  if (!(error instanceof DieError)) throw error;
  console.error(error.message);
  process.exit(2);
}
