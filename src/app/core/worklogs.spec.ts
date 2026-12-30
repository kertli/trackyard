import { TestBed } from '@angular/core/testing';
import { Api } from './api';
import { Jira } from './jira';
import { Issue, RawWorklog } from './types';
import { Worklogs } from './worklogs';

const entry: RawWorklog = {
  id: '1',
  started: '2026-01-05T09:00:00.000+0000',
  timeSpentSeconds: 60,
};

const issue = (total: number, updated = 'v1') =>
  ({
    id: '1',
    key: 'ORB-1',
    fields: { summary: 'Checkout', updated, worklog: { worklogs: [entry], total } },
  }) as Issue;

describe('Worklogs.inRange', () => {
  const request = vi.fn();
  const searchAll = vi.fn();
  let worklogs: Worklogs;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    request.mockReset().mockResolvedValue({ worklogs: [entry], total: 1 });
    TestBed.configureTestingModule({
      providers: [
        { provide: Api, useValue: { jira: request } },
        { provide: Jira, useValue: { searchAll } },
      ],
    });
    worklogs = TestBed.inject(Worklogs);
  });

  const load = () => worklogs.inRange('2026-01-01', '2026-01-07', false);

  it('uses the work log that came with the search results', async () => {
    searchAll.mockResolvedValue({ issues: [issue(1)] });
    expect(await load()).toHaveLength(1);
    expect(request).not.toHaveBeenCalled();
  });

  it('downloads a cut-off work log once, and again only after the issue is updated', async () => {
    searchAll.mockResolvedValue({ issues: [issue(25)] });
    await load();
    await load();
    expect(request).toHaveBeenCalledTimes(1);

    searchAll.mockResolvedValue({ issues: [issue(26, 'v2')] });
    await load();
    expect(request).toHaveBeenCalledTimes(2);
  });
});
