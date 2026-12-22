export interface Author {
  login: string;
  __typename: string;
}

export interface GqlComment {
  url: string;
  body: string;
  createdAt: string;
  author: Author | null;
  isMinimized?: boolean;
  reactionGroups?: { content: string; viewerHasReacted: boolean }[];
}

export interface GqlPr {
  number: number;
  url: string;
  commits: { nodes: { commit: { oid: string; messageHeadline: string; committedDate: string } }[] };
  reviewThreads: {
    nodes: {
      isResolved: boolean;
      isOutdated: boolean;
      path: string;
      line: number | null;
      originalLine: number | null;
      comments: { nodes: GqlComment[] };
    }[];
  };
  reviews: { nodes: GqlComment[] };
  comments: { nodes: GqlComment[] };
}

export interface Note {
  author: string;
  isMe: boolean;
  isBot: boolean;
  body: string;
  createdAt: string;
}

export interface Item {
  kind: 'thread' | 'review' | 'conversation';
  pr: number;
  url: string;
  path?: string;
  line?: number;
  reviewer: string;
  reviewerIsBot: boolean;
  feedback: string;
  answers: Note[];
  after: Note[];
  closed: boolean;
  outdated: boolean;
  vote?: string;
  shas: string[];
  laterCommits: string[];
  laterFeedback: string[];
}

export const OUTCOMES = ['fixed', 'declined', 'out-of-scope', 'asked', 'outdated', 'none'] as const;
export const RESPONSES = ['accepted', 'pushback', 'reraised', 'reverted', 'silent'] as const;
export const CAUSES = ['decide', 'fix', 'reply', 'process', 'reviewer', 'none'] as const;

export interface Judgment {
  url: string;
  outcome: (typeof OUTCOMES)[number];
  response: (typeof RESPONSES)[number];
  cause: (typeof CAUSES)[number];
  reason: string;
}

const SHA = /\/commit\/(?<sha>[0-9a-f]{7,40})/giu;
const RE_LINK = /^\s*[-*]\s*Re \[[^\]]*\]\((?<url>https:\/\/github\.com\/[^)\s]+)\)/gimu;

export function linkedShas(body: string): string[] {
  return [...new Set([...body.matchAll(SHA)].map((match) => match.groups!.sha.slice(0, 7)))];
}

export function answeredUrls(body: string): { url: string; line: string }[] {
  return body
    .split('\n')
    .flatMap((line) =>
      [...`${line}\n`.matchAll(RE_LINK)].map((match) => ({ line: line.trim(), url: match.groups!.url })),
    );
}

function isBot(comment: GqlComment): boolean {
  return comment.author?.__typename === 'Bot';
}

// A bot can post under the author's login, and what it posts is still feedback.
function isMine(comment: GqlComment, me: string): boolean {
  return comment.author?.login === me && !isBot(comment);
}

function toNote(comment: GqlComment, me: string): Note {
  return {
    author: comment.author?.login ?? '',
    body: comment.body,
    createdAt: comment.createdAt,
    isBot: isBot(comment),
    isMe: isMine(comment, me),
  };
}

function vote(comment: GqlComment): string | undefined {
  return comment.reactionGroups?.find((group) => group.viewerHasReacted && group.content.startsWith('THUMBS_'))
    ?.content;
}

function laterCommits(pr: GqlPr, since: string): string[] {
  return pr.commits.nodes
    .filter((node) => node.commit.committedDate > since)
    .map((node) => `${node.commit.oid.slice(0, 7)} ${node.commit.messageHeadline}`);
}

function firstLine(body: string): string {
  return body.trim().split('\n')[0]?.slice(0, 200) ?? '';
}

type Thread = GqlPr['reviewThreads']['nodes'][number];

function threadItem(pr: GqlPr, thread: Thread, me: string): Item[] {
  const [first, ...rest] = thread.comments.nodes;
  if (!first || isMine(first, me)) return [];
  const notes = rest.map((comment) => toNote(comment, me));
  const firstAnswer = notes.findIndex((note) => note.isMe);
  if (firstAnswer === -1) return [];
  const since = notes[firstAnswer].createdAt;
  const answers = notes.filter((note) => note.isMe);
  return [
    {
      after: notes.slice(firstAnswer).filter((note) => !note.isMe),
      answers,
      closed: thread.isResolved,
      feedback: first.body,
      kind: 'thread',
      laterCommits: laterCommits(pr, since),
      laterFeedback: pr.reviewThreads.nodes
        .filter((other) => other !== thread && other.path === thread.path)
        .map((other) => other.comments.nodes[0])
        .filter(
          (comment): comment is GqlComment => Boolean(comment) && comment.createdAt > since && !isMine(comment, me),
        )
        .map((comment) => `${comment.url} ${firstLine(comment.body)}`),
      line: thread.line ?? thread.originalLine ?? undefined,
      outdated: thread.isOutdated,
      path: thread.path,
      pr: pr.number,
      reviewer: first.author?.login ?? '',
      reviewerIsBot: isBot(first),
      shas: linkedShas(answers.map((note) => note.body).join('\n')),
      url: first.url,
      vote: vote(first),
    },
  ];
}

function groupedItems(pr: GqlPr, me: string): Item[] {
  const sources = [
    ...pr.reviews.nodes.map((comment) => ({ c: comment, kind: 'review' as const })),
    ...pr.comments.nodes.map((comment) => ({ c: comment, kind: 'conversation' as const })),
  ];
  const byUrl = new Map(sources.map((source) => [source.c.url, source]));
  const seen = new Set<string>();
  const mine = pr.comments.nodes.filter((comment) => isMine(comment, me));

  return mine.flatMap((reply) =>
    answeredUrls(reply.body).flatMap(({ url, line }) => {
      const source = byUrl.get(url);
      if (!source || seen.has(url)) return [];
      seen.add(url);
      const { c, kind } = source;
      const reviewer = c.author?.login ?? '';
      const later = sources
        .map((entry) => entry.c)
        .filter((comment) => comment.createdAt > reply.createdAt && !isMine(comment, me) && comment.body.trim() !== '');
      return [
        {
          after: later.filter((comment) => comment.author?.login === reviewer).map((comment) => toNote(comment, me)),
          answers: [{ ...toNote(reply, me), body: line }],
          closed: c.isMinimized ?? false,
          feedback: c.body,
          kind,
          laterCommits: laterCommits(pr, reply.createdAt),
          laterFeedback: later
            .filter((comment) => comment.author?.login !== reviewer)
            .map((comment) => `${comment.url} ${firstLine(comment.body)}`),
          outdated: false,
          pr: pr.number,
          reviewer,
          reviewerIsBot: isBot(c),
          shas: linkedShas(line),
          url,
          vote: vote(c),
        },
      ];
    }),
  );
}

export function buildItems(pr: GqlPr, me: string): Item[] {
  return [...pr.reviewThreads.nodes.flatMap((thread) => threadItem(pr, thread, me)), ...groupedItems(pr, me)];
}

function clip(body: string, max: number): string {
  const text = body.trim();
  return text.length > max ? `${text.slice(0, max)}\n[…clipped]` : text;
}

function renderNotes(notes: Note[]): string {
  return notes
    .map((note) => `- **${note.isMe ? 'author' : note.author}${note.isBot ? ' (bot)' : ''}**: ${clip(note.body, 800)}`)
    .join('\n');
}

function section(title: string, lines: string[]): string {
  return lines.length > 0 ? `\n### ${title}\n${lines.join('\n')}` : '';
}

function header(item: Item): string {
  const where = item.path ? `${item.path}${item.line ? `:${item.line}` : ''}` : item.kind;
  const flags = [
    `reviewer ${item.reviewer}${item.reviewerIsBot ? ' (bot)' : ''}`,
    item.closed ? 'closed' : 'open',
    item.outdated && 'outdated',
    item.vote && `author voted ${item.vote}`,
  ].filter(Boolean);
  return `PR ${item.pr} · ${where} · ${flags.join(' · ')}`;
}

export function renderItem(item: Item): string {
  return [
    `## ${item.url}`,
    header(item),
    '',
    '### Feedback',
    clip(item.feedback, 1500),
    '',
    '### Author answer',
    renderNotes(item.answers),
    item.after.length > 0 ? `\n### Reviewer after the answer\n${renderNotes(item.after)}` : '',
    section(
      'Commits after the answer',
      item.laterCommits.map((commit) => `- ${commit}`),
    ),
    section(
      `Later feedback on the same ${item.path ? 'file' : 'PR'}`,
      item.laterFeedback.map((feedback) => `- ${feedback}`),
    ),
    item.shas.length > 0 ? `\nLinked commits: ${item.shas.join(', ')}` : '',
  ]
    .filter((block) => block !== '')
    .join('\n');
}

export function hasSignal(item: Item): boolean {
  return (
    item.after.length > 0 ||
    item.laterFeedback.length > 0 ||
    item.laterCommits.some((commit) => /\brevert/iu.test(commit))
  );
}

export function silentFixes(items: Item[], limit: number): Item[] {
  const fixes = items.filter((item) => !hasSignal(item) && item.shas.length > 0);
  if (fixes.length <= limit) return fixes;
  return Array.from({ length: limit }, (_, index) => fixes[Math.floor((index * fixes.length) / limit)]);
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function parseJudgment(line: string): Judgment | string {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return `not JSON: ${line.slice(0, 80)}`;
  }
  const j = raw as Partial<Judgment>;
  if (typeof j.url !== 'string') return `no url: ${line.slice(0, 80)}`;
  if (!OUTCOMES.includes(j.outcome!)) return `${j.url}: bad outcome ${String(j.outcome)}`;
  if (!RESPONSES.includes(j.response!)) return `${j.url}: bad response ${String(j.response)}`;
  if (!CAUSES.includes(j.cause!)) return `${j.url}: bad cause ${String(j.cause)}`;
  if (typeof j.reason !== 'string') return `${j.url}: no reason`;
  return j as Judgment;
}

export interface Tally {
  byOutcome: Record<string, Record<string, number>>;
  causes: { cause: string; count: number; prs: number; reviewers: number; reasons: string[] }[];
  missing: string[];
  extra: string[];
  silent: number;
}

export function tally(items: Item[], judgments: Judgment[]): Tally {
  const itemByUrl = new Map(items.map((item) => [item.url, item]));
  const judged = new Map(judgments.map((judgment) => [judgment.url, judgment]));
  const byOutcome: Tally['byOutcome'] = {};
  const causeMap = new Map<string, { items: Item[]; reasons: string[] }>();

  for (const j of judged.values()) {
    const item = itemByUrl.get(j.url);
    if (item) {
      byOutcome[j.outcome] ??= {};
      byOutcome[j.outcome][j.response] = (byOutcome[j.outcome][j.response] ?? 0) + 1;
      if (j.response !== 'accepted' && j.response !== 'silent' && j.cause !== 'none') {
        const entry = causeMap.get(j.cause) ?? { items: [], reasons: [] };
        entry.items.push(item);
        entry.reasons.push(`${j.response} · ${j.reason} · ${j.url}`);
        causeMap.set(j.cause, entry);
      }
    }
  }

  return {
    byOutcome,
    causes: [...causeMap.entries()]
      .map(([cause, e]) => ({
        cause,
        count: e.items.length,
        prs: new Set(e.items.map((item) => item.pr)).size,
        reasons: e.reasons,
        reviewers: new Set(e.items.map((item) => item.reviewer)).size,
      }))
      .toSorted((first, second) => second.count - first.count),
    extra: [...judged.keys()].filter((url) => !itemByUrl.has(url)),
    missing: items.filter((item) => hasSignal(item) && !judged.has(item.url)).map((item) => item.url),
    silent: items.filter((item) => !hasSignal(item)).length,
  };
}
