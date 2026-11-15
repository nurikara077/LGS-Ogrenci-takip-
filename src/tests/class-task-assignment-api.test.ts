import {afterEach, describe, expect, it, vi} from 'vitest';
import {supabaseDataStore} from '../repositories';

afterEach(() => vi.unstubAllGlobals());

const assignment = {
  teacherId: 'teacher-1',
  subjectId: 'subject-1',
  resourceId: 'resource-1',
  resourceTopicId: 'topic-1',
  taskDate: '2026-10-25',
  dueDate: '2026-10-31',
  taskType: 'TOPIC_TARGET' as const,
  startPage: 8,
  endPage: 29,
};

const task = {
  id: 'task-1',
  studentId: 'student-1',
  teacherId: 'teacher-1',
  subjectId: 'subject-1',
  resourceId: 'resource-1',
  resourceTopicId: 'topic-1',
  taskDate: '2026-10-25',
  dueDate: '2026-10-31',
  taskType: 'TOPIC_TARGET',
  status: 'PLANNED',
  verificationStatus: 'PENDING',
  isCompleted: false,
  createdAt: '2026-10-25T12:00:00.000Z',
};

describe('Supabase class task assignment request', () => {
  it('sends one class-scoped atomic request and returns server-confirmed counts', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {tasks: [task], studentCount: 1, createdCount: 1, replayed: false},
    }), {status: 200, headers: {'Content-Type': 'application/json'}}));
    vi.stubGlobal('fetch', fetchMock);

    const result = await supabaseDataStore.dailyTasks.createForClass!({
      classId: 'class-1',
      idempotencyKey: 'a'.repeat(64),
      assignments: [assignment],
    });

    expect(result).toMatchObject({studentCount: 1, createdCount: 1, replayed: false});
    expect(result.tasks).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(request).toMatchObject({
      action: 'task-create-class-batch',
      classId: 'class-1',
      teacherId: 'teacher-1',
      idempotencyKey: 'a'.repeat(64),
      data: {assignments: [assignment]},
    });
    expect(request.data).not.toHaveProperty('studentIds');
  });

  it('sends an explicit partial-recipient list through the same atomic batch request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {tasks: [task], studentCount: 1, createdCount: 1, replayed: false},
    }), {status: 200, headers: {'Content-Type': 'application/json'}}));
    vi.stubGlobal('fetch', fetchMock);

    await supabaseDataStore.dailyTasks.createForClass!({
      classId: 'class-1',
      idempotencyKey: 'e'.repeat(64),
      studentIds: ['student-1'],
      assignments: [assignment],
    });

    const request = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(request.data).toMatchObject({
      assignments: [assignment],
      studentIds: ['student-1'],
    });
  });

  it('reports non-JSON HTTP failures instead of masking status and content type', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>timeout</html>', {
      status: 504,
      headers: {'Content-Type': 'text/html'},
    })));

    await expect(supabaseDataStore.dailyTasks.createForClass!({
      classId: 'class-1',
      idempotencyKey: 'b'.repeat(64),
      assignments: [assignment],
    })).rejects.toThrow('HTTP 504; text/html');
  });

  it('keeps the server result on an idempotent replay without fabricating a second count', async () => {
    const response = (replayed: boolean) => new Response(JSON.stringify({
      success: true,
      data: {tasks: [task], studentCount: 1, createdCount: 1, replayed},
    }), {status: 200, headers: {'Content-Type': 'application/json'}});
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => Promise.resolve(response(false)))
      .mockImplementationOnce(() => Promise.resolve(response(true)));
    vi.stubGlobal('fetch', fetchMock);
    const input = {
      classId: 'class-1',
      idempotencyKey: 'c'.repeat(64),
      assignments: [assignment],
    };

    const first = await supabaseDataStore.dailyTasks.createForClass!(input);
    const retry = await supabaseDataStore.dailyTasks.createForClass!(input);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(first).toMatchObject({createdCount: 1, replayed: false});
    expect(retry).toMatchObject({createdCount: 1, replayed: true});
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).idempotencyKey)
      .toBe(JSON.parse(fetchMock.mock.calls[1][1].body as string).idempotencyKey);
  });

  it('retries a lost response with the same idempotency key', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('connection lost after request'))
      .mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify({
        success: true,
        data: {tasks: [task], studentCount: 1, createdCount: 1, replayed: true},
      }), {status: 200, headers: {'Content-Type': 'application/json'}})));
    vi.stubGlobal('fetch', fetchMock);
    const input = {
      classId: 'class-1',
      idempotencyKey: 'd'.repeat(64),
      assignments: [assignment],
    };

    await expect(supabaseDataStore.dailyTasks.createForClass!(input))
      .rejects.toThrow('Veri servisine ulaşılamadı');
    await expect(supabaseDataStore.dailyTasks.createForClass!(input))
      .resolves.toMatchObject({studentCount: 1, createdCount: 1, replayed: true});

    const firstRequest = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    const retryRequest = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(retryRequest.idempotencyKey).toBe(firstRequest.idempotencyKey);
    expect(retryRequest.data.assignments).toEqual(firstRequest.data.assignments);
  });
});
