import type {
  IResourceRepository,
  IResourceTopicRepository,
  ISubjectRepository,
} from '../repositories/interfaces/IRepository';
import type { Resource, ResourceTopic, Subject } from '../types';
import { googleSheetsDataStore } from '../repositories';

type ResourceRepository = Pick<IResourceRepository, 'getAll' | 'create'>;
type ResourceTopicRepository = Pick<IResourceTopicRepository, 'getAll' | 'create'>;
type SubjectRepository = Pick<ISubjectRepository, 'getAll'>;

export type FenResourceImportOptions = {
  dryRun?: boolean;
  resources?: ResourceRepository;
  resourceTopics?: ResourceTopicRepository;
  subjects?: SubjectRepository;
  now?: string;
};

export type FenResourceImportResult = {
  dryRun: boolean;
  subjectId: string;
  resources: Array<{
    id: string;
    title: string;
    status: 'existing' | 'created' | 'planned';
    topicCount: number;
    topicsCreated: number;
    topicsPlanned: number;
  }>;
  totalTopics: number;
};

type TopicSpec = {
  title: string;
  startPage: number;
  endPage: number;
};

type ResourceSpec = {
  key: string;
  title: string;
  publisher: string;
  topics: TopicSpec[];
};

const FEN_SUBJECT_NAME = 'fen bilimleri';
const RESOURCE_SPECS: ResourceSpec[] = [
  {
    key: 'yargi-8-fen-15-deneme',
    title: '8. Sınıf Fen Bilimleri 15 Branş Denemeleri',
    publisher: 'Yargı Yayınları / Yargı Ders Arkadaşım',
    topics: Array.from({length: 15}, (_, index) => ({
      title: `${index + 1}. Deneme`,
      startPage: index === 0 ? 5 : 5 + (index * 8),
      endPage: index === 9 ? 85 : index === 10 ? 92 : index === 11 ? 100 : index === 12 ? 108 : index === 13 ? 116 : index === 14 ? 124 : 12 + (index * 8),
    })),
  },
  {
    key: 'fenomen-okul-8b-fen-soru-bankasi',
    title: '8B Fenomen Fen Bilimleri Soru Bankası',
    publisher: 'Fenomen Okul',
    topics: [
      ['Mevsimlerin Oluşumu – Test 1', 5, 10],
      ['Mevsimlerin Oluşumu – Test 2', 11, 17],
      ['Mevsimlerin Oluşumu – Test 3', 18, 23],
      ['İklim ve Hava Hareketleri – Test 4', 24, 28],
      ['İklim ve Hava Hareketleri – Test 5', 29, 34],
      ['DNA ve Genetik Kod – Test 1', 35, 42],
      ['DNA ve Genetik Kod – Test 2', 43, 51],
      ['Kalıtım – Test 3', 52, 57],
      ['Kalıtım – Test 4', 58, 63],
      ['Mutasyon-Modifikasyon – Test 5', 64, 68],
      ['Mutasyon-Modifikasyon – Test 6', 69, 72],
      ['Adaptasyon – Test 7', 73, 79],
      ['Adaptasyon – Test 8', 80, 87],
      ['Biyoteknoloji – Test 9', 88, 98],
      ['Katı Basıncı – Test 1', 99, 107],
      ['Katı Basıncı – Test 2', 108, 114],
      ['Sıvı Basıncı – Test 3', 115, 121],
      ['Sıvı Basıncı – Test 4', 122, 128],
      ['Gaz Basıncı – Test 5', 129, 135],
      ['Basıncın Günlük Yaşamdaki Uygulamaları – Test 6', 136, 142],
      ['Periyodik Sistem – Test 1', 143, 146],
      ['Periyodik Sistem – Test 2', 147, 150],
      ['Fiziksel ve Kimyasal Değişimler – Test 3', 151, 156],
      ['Kimyasal Tepkimeler – Test 4', 157, 160],
      ['Kimyasal Tepkimeler – Test 5', 161, 165],
      ['Asitler ve Bazlar – Test 6', 166, 169],
      ['Asitler ve Bazlar – Test 7', 170, 174],
      ['Maddenin Isı ile Etkileşimi – Test 8', 175, 178],
      ['Maddenin Isı ile Etkileşimi – Test 9', 179, 182],
      ['Maddenin Isı ile Etkileşimi – Test 10', 183, 186],
      ["Türkiye'de Kimya Endüstrisi – Test 11", 187, 192],
      ['Makaralar – Test 1', 193, 196],
      ['Makaralar – Test 2', 197, 201],
      ['Kaldıraçlar – Test 3', 202, 206],
      ['Kaldıraçlar – Test 4', 207, 210],
      ['Eğik Düzlem – Test 5', 211, 214],
      ['Çıkrık-Vida-Dişli-Kasnak – Test 6', 215, 222],
      ['Bileşik Makine – Test 7', 223, 228],
      ['Besin Zinciri ve Enerji Akışı – Test 1', 229, 235],
      ['Fotosentez – Test 2', 236, 241],
      ['Solunum – Test 3', 242, 246],
      ['Fotosentez-Solunum – Test 4', 247, 251],
      ['Madde Döngüleri ve Çevre Sorunları – Test 5', 252, 256],
      ['Madde Döngüleri ve Çevre Sorunları – Test 6', 257, 260],
      ['Sürdürülebilir Kalkınma – Test 7', 261, 264],
      ['Elektrik Yükleri ve Elektriklenme – Test 1', 265, 268],
      ['Elektrik Yükleri ve Elektriklenme – Test 2', 269, 273],
      ['Elektrik Yüklü Cisimler – Test 3', 274, 277],
      ['Elektrik Yüklü Cisimler – Test 4', 278, 281],
      ['Elektrik Enerjisi Dönüşümü – Test 5', 282, 286],
    ].map(([title, startPage, endPage]) => ({
      title: String(title),
      startPage: Number(startPage),
      endPage: Number(endPage),
    })),
  },
];

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

function resourceId(spec: ResourceSpec): string {
  return `res-import-${spec.key}`;
}

function topicId(spec: ResourceSpec, index: number): string {
  return `${resourceId(spec)}-topic-${String(index + 1).padStart(2, '0')}`;
}

function validateSpecs(): void {
  if (RESOURCE_SPECS[0].topics.length !== 15 || RESOURCE_SPECS[1].topics.length !== 50) {
    throw new Error('Fen kaynak import tanımı tam olarak 15 ve 50 konu/test içermelidir.');
  }

  RESOURCE_SPECS.forEach((spec) => {
    spec.topics.forEach((topic, index) => {
      if (!Number.isInteger(topic.startPage) || !Number.isInteger(topic.endPage)
        || topic.startPage < 1 || topic.endPage < topic.startPage) {
        throw new Error(`${spec.title} konu ${index + 1} için geçersiz sayfa aralığı.`);
      }
    });
  });
}

function selectFenSubject(subjects: Subject[]): Subject {
  const matches = subjects.filter((subject) => normalizeText(subject.name) === FEN_SUBJECT_NAME);
  if (matches.length !== 1) {
    throw new Error(`Dersler içinde Fen Bilimleri için benzersiz subject ID bulunamadı (${matches.length} eşleşme).`);
  }
  return matches[0];
}

function sameResource(resource: Resource, spec: ResourceSpec, subjectId: string): boolean {
  return normalizeText(resource.title) === normalizeText(spec.title)
    && normalizeText(resource.publisher) === normalizeText(spec.publisher)
    && resource.gradeLevel === 8
    && resource.subjectId === subjectId;
}

function sameTopic(topic: ResourceTopic, expected: TopicSpec): boolean {
  return topic.title === expected.title
    && topic.startPage === expected.startPage
    && topic.endPage === expected.endPage;
}

export async function importFen8Resources(
  options: FenResourceImportOptions = {},
): Promise<FenResourceImportResult> {
  validateSpecs();

  const dryRun = options.dryRun !== false;
  const resources = options.resources ?? googleSheetsDataStore.resources;
  const resourceTopics = options.resourceTopics ?? googleSheetsDataStore.resourceTopics;
  const subjects = options.subjects ?? googleSheetsDataStore.subjects;
  const now = options.now ?? new Date().toISOString();
  const subject = selectFenSubject(await subjects.getAll());
  const existingResources = await resources.getAll();
  const existingTopics = await resourceTopics.getAll();

  const result: FenResourceImportResult = {
    dryRun,
    subjectId: subject.id,
    resources: [],
    totalTopics: RESOURCE_SPECS.reduce((sum, spec) => sum + spec.topics.length, 0),
  };

  for (const spec of RESOURCE_SPECS) {
    const expectedId = resourceId(spec);
    const byId = existingResources.find((resource) => resource.id === expectedId);
    const byFingerprint = existingResources.find((resource) => sameResource(resource, spec, subject.id));
    if (byId && !sameResource(byId, spec, subject.id)) {
      throw new Error(`Deterministik kaynak ID'si başka bir kayıt tarafından kullanılıyor: ${expectedId}.`);
    }
    if (byFingerprint && byFingerprint.id !== expectedId) {
      throw new Error(`Aynı kaynak farklı bir ID ile zaten mevcut: ${byFingerprint.id}.`);
    }

    const existingResource = byId ?? byFingerprint;
    const targetResource: Resource = existingResource ?? {
      id: expectedId,
      subjectId: subject.id,
      title: spec.title,
      publisher: spec.publisher,
      gradeLevel: 8,
      totalPages: spec.topics.at(-1)?.endPage ?? 0,
      startPage: spec.topics[0]?.startPage ?? 1,
      endPage: spec.topics.at(-1)?.endPage ?? 0,
      isArchived: false,
      status: 'ACTIVE',
      isDeleted: false,
      createdAt: now,
    };

    const existingResourceTopics = existingTopics.filter((topic) => topic.resourceId === targetResource.id);
    const createdTopicIds = new Set(existingResourceTopics.map((topic) => topic.id));
    let topicsCreated = 0;
    let topicsPlanned = 0;

    let resourceStatus: 'existing' | 'created' | 'planned' = existingResource ? 'existing' : 'planned';
    if (!existingResource && !dryRun) {
      await resources.create(targetResource);
      resourceStatus = 'created';
    }

    for (const [index, expectedTopic] of spec.topics.entries()) {
      const expectedTopicId = topicId(spec, index);
      const topicById = existingResourceTopics.find((topic) => topic.id === expectedTopicId);
      const topicByContent = existingResourceTopics.find((topic) => sameTopic(topic, expectedTopic));
      if (topicById && !sameTopic(topicById, expectedTopic)) {
        throw new Error(`Konu ID'si başka içerikle kullanılıyor: ${expectedTopicId}.`);
      }
      if (topicByContent && topicByContent.id !== expectedTopicId) {
        throw new Error(`Aynı konu farklı bir ID ile zaten mevcut: ${topicByContent.id}.`);
      }
      if (topicById || topicByContent) {
        createdTopicIds.add((topicById ?? topicByContent).id);
        continue;
      }

      const topic: ResourceTopic = {
        id: expectedTopicId,
        resourceId: targetResource.id,
        title: expectedTopic.title,
        startPage: expectedTopic.startPage,
        endPage: expectedTopic.endPage,
        orderIndex: index + 1,
      };
      topicsPlanned += 1;
      if (!dryRun) {
        await resourceTopics.create(topic);
        topicsCreated += 1;
      }
    }

    result.resources.push({
      id: targetResource.id,
      title: targetResource.title,
      status: resourceStatus,
      topicCount: createdTopicIds.size + topicsPlanned,
      topicsCreated,
      topicsPlanned,
    });
  }

  if (!dryRun) {
    const readBackResources = await resources.getAll();
    const readBackTopics = await resourceTopics.getAll();
    for (const spec of RESOURCE_SPECS) {
      const resource = readBackResources.find((item) => item.id === resourceId(spec));
      const topics = readBackTopics.filter((item) => item.resourceId === resourceId(spec));
      if (!resource || !sameResource(resource, spec, subject.id) || topics.length !== spec.topics.length) {
        throw new Error(`${spec.title} read-back doğrulaması başarısız.`);
      }
      spec.topics.forEach((topic, index) => {
        const persistedTopic = topics.find((item) => item.id === topicId(spec, index));
        if (!persistedTopic || !sameTopic(persistedTopic, topic)) {
          throw new Error(`${spec.title} konu ${index + 1} read-back doğrulaması başarısız.`);
        }
      });
    }
  }

  return result;
}
