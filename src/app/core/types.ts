export interface JiraUser {
  accountId?: string;
  name?: string;
  key?: string;
  displayName: string;
  emailAddress?: string;
}

export interface Named {
  id?: string;
  name: string;
}

export type StatusCategory = 'new' | 'indeterminate' | 'done';

export interface Status {
  id: string;
  name: string;
  statusCategory: { key: StatusCategory; name: string };
}

export interface Project {
  id: string;
  key: string;
  name: string;
  projectTypeKey?: string;
  lead?: JiraUser;
  description?: string;
  issueTypes?: IssueType[];
}

export interface IssueType extends Named {
  subtask?: boolean;
}

export interface Attachment {
  id: string;
  filename: string;
  size: number;
  mimeType: string;
  created: string;
  author?: JiraUser;
  content: string;
}

export interface IssueRef {
  id: string;
  key: string;
  fields: { summary: string; status: Status; issuetype?: IssueType };
}

export interface IssueLink {
  id: string;
  type: { name: string; inward: string; outward: string };
  inwardIssue?: IssueRef;
  outwardIssue?: IssueRef;
}

export interface Comment {
  id: string;
  author: JiraUser;
  body: string;
  created: string;
  updated: string;
}

export interface RawWorklog {
  id: string;
  issueId?: string;
  author?: JiraUser;
  started: string;
  timeSpentSeconds: number;
  comment?: string;
}

export interface Worklog {
  id: string;
  issueId: string;
  issueKey: string;
  summary: string;
  authorId: string;
  authorName: string;
  started: string;
  /** Local calendar day, `yyyy-MM-dd`. */
  day: string;
  seconds: number;
  comment: string;
}

export interface IssueFields {
  summary: string;
  description?: string | null;
  status: Status;
  priority?: Named | null;
  issuetype: IssueType;
  project: { id: string; key: string; name: string };
  assignee?: JiraUser | null;
  reporter?: JiraUser | null;
  creator?: JiraUser | null;
  created: string;
  updated: string;
  duedate?: string | null;
  resolution?: Named | null;
  resolutiondate?: string | null;
  environment?: string | null;
  labels?: string[];
  components?: Named[];
  fixVersions?: Named[];
  versions?: Named[];
  timespent?: number | null;
  timeestimate?: number | null;
  timeoriginalestimate?: number | null;
  comment?: { comments: Comment[]; total: number };
  worklog?: { worklogs: RawWorklog[]; total: number };
  attachment?: Attachment[];
  subtasks?: IssueRef[];
  issuelinks?: IssueLink[];
  parent?: IssueRef;
  votes?: { votes: number };
  watches?: { watchCount: number; isWatching: boolean };
  [custom: string]: unknown;
}

export interface Transition {
  id: string;
  name: string;
  to: Status;
}

export interface ChangeHistory {
  id: string;
  author?: JiraUser;
  created: string;
  items: { field: string; fromString?: string | null; toString?: string | null }[];
}

export interface Issue {
  id: string;
  key: string;
  fields: IssueFields;
  renderedFields?: {
    description?: string | null;
    environment?: string | null;
    comment?: { comments: { id: string; body: string }[] };
  };
  names?: Record<string, string>;
  changelog?: { histories: ChangeHistory[] };
  transitions?: Transition[];
}

export interface RemoteLink {
  id: number;
  object: { url: string; title: string };
}

export interface SearchPage {
  issues: Issue[];
  total?: number;
  next?: string;
}

export interface Board {
  id: number;
  name: string;
  type: string;
  location?: { projectKey?: string; projectName?: string };
}

export interface BoardColumn {
  name: string;
  statuses: { id: string }[];
}

export interface Sprint {
  id: number;
  name: string;
  state: 'active' | 'future' | 'closed';
  startDate?: string;
  endDate?: string;
  goal?: string;
}

export interface ServerInfo {
  serverTitle: string;
  version: string;
  deploymentType?: string;
}
