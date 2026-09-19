import { describe, expect, it, vi } from 'vitest';
import { importFen8Resources } from '../migrations/import-fen-8-resources';
import type { Resource, ResourceTopic, Subject } from '../types';

const subject: Subject = {
  id: 'sheet-fen-8',
  name: 'Fen Bilimleri',
  code: 'FEN',
  colorHex: '#059669',
};

function repositories(initialResources: Resource[] = [], initialTopics: ResourceTopic[] = []) {
  const resources = [...initialResources];
  const resourceTopics = [...initialTopics];
  return {
    resources: {
      getAll: vi.fn(async () => [...resources]),
      create: vi.fn(async (resource: Resource) => {
        resources.push(resource);
        return resource;
      }),
    },
    resourceTopics: {
      getAll: vi.fn(async () => [...resourceTopics]),
      create: vi.fn(async (topic: ResourceTopic) => {
        resourceTopics.push(topic);
        return topic;
      }),
    },
    subjects: {
      getAll: vi.fn(async () => [subject]),
    },
  };
}

describe('Fen 8 kaynak idempotent import', () => {
  it('dry-run varsayılanında hiçbir kayıt yazmaz ve 15/50 planını raporlar', async () => {
    const repos = repositories();
    const result = await importFen8Resources(repos);

    expect(result.dryRun).toBe(true);
    expect(result.subjectId).toBe('sheet-fen-8');
    expect(result.totalTopics).toBe(65);
    expect(result.resources.map((resource) => resource.topicCount)).toEqual([15, 50]);
    expect(repos.resources.create).not.toHaveBeenCalled();
    expect(repos.resourceTopics.create).not.toHaveBeenCalled();
  });

  it('dryRun=false ile iki kaynağı ve tüm 65 konuyu oluşturur, sonra read-back doğrular', async () => {
    const repos = repositories();
    const result = await importFen8Resources({...repos, dryRun: false, now: '2026-09-19T00:00:00.000Z'});

    expect(result.resources.map((resource) => resource.status)).toEqual(['created', 'created']);
    expect(repos.resources.create).toHaveBeenCalledTimes(2);
    expect(repos.resourceTopics.create).toHaveBeenCalledTimes(65);
    expect(repos.resources.getAll).toHaveBeenCalledTimes(2);
    expect(repos.resourceTopics.getAll).toHaveBeenCalledTimes(2);
  });

  it('aynı repository ile ikinci çalıştırmada tekrar create yapmaz', async () => {
    const repos = repositories();

    await importFen8Resources({...repos, dryRun: false});
    const resourceCreateCount = repos.resources.create.mock.calls.length;
    const topicCreateCount = repos.resourceTopics.create.mock.calls.length;

    const result = await importFen8Resources({...repos, dryRun: false});

    expect(result.resources.map((resource) => resource.status)).toEqual(['existing', 'existing']);
    expect(repos.resources.create).toHaveBeenCalledTimes(resourceCreateCount);
    expect(repos.resourceTopics.create).toHaveBeenCalledTimes(topicCreateCount);
  });

  it('Fen Bilimleri subject ID benzersiz değilse yazma yapmadan durur', async () => {
    const repos = repositories();
    repos.subjects.getAll.mockResolvedValue([
      subject,
      {...subject, id: 'another-fen'},
    ]);

    await expect(importFen8Resources({...repos, dryRun: false}))
      .rejects.toThrow('benzersiz subject ID');
    expect(repos.resources.create).not.toHaveBeenCalled();
    expect(repos.resourceTopics.create).not.toHaveBeenCalled();
  });

  it('deterministik ID çakışmasını mevcut farklı kayıtla sessizce kabul etmez', async () => {
    const repos = repositories([{
      id: 'res-import-yargi-8-fen-15-deneme',
      subjectId: subject.id,
      title: 'Başka Kaynak',
      publisher: 'Başka Yayıncı',
      gradeLevel: 8,
      totalPages: 1,
      startPage: 1,
      endPage: 1,
      status: 'ACTIVE',
      createdAt: '2026-09-19T00:00:00.000Z',
    }]);

    await expect(importFen8Resources({...repos, dryRun: false}))
      .rejects.toThrow('başka bir kayıt tarafından kullanılıyor');
    expect(repos.resources.create).not.toHaveBeenCalled();
  });
});
