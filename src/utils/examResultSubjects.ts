import type {ExamSocialSubjectVariant, ExamSubjectKey} from '../types';

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const subjectAliases: Record<ExamSubjectKey, {codes: string[]; names: string[]}> = {
  turkish: {codes: ['tur', 'tr', 'turk', 'turkce'], names: ['turkce', 'turkish']},
  social: {
    codes: ['sos', 'sosyal', 'ink', 'inkilap'],
    names: ['sosyal bilgiler', 'inkilap tarihi', 'sosyal', 'social studies'],
  },
  religion: {
    codes: ['din', 'dkab', 'dka'],
    names: ['din kulturu', 'din ve ahlak', 'religion'],
  },
  english: {
    codes: ['ing', 'ingilizce', 'yd', 'yab', 'eng'],
    names: ['ingilizce', 'yabanci dil', 'english'],
  },
  math: {codes: ['mat', 'matem', 'matematik'], names: ['matematik', 'mathematics', 'math']},
  science: {codes: ['fen', 'fenbilimleri'], names: ['fen bilimleri', 'science']},
};

export function getExamSocialSubjectVariantFromLabel(label: string): ExamSocialSubjectVariant | undefined {
  const tokens = normalize(label).split(' ');
  const hasSocialStudies = tokens.some((token) => ['sosyal', 'sos', 'social'].includes(token));
  const hasRevolutionHistory = tokens.some((token) => ['inkilap', 'ink', 'revolution'].includes(token));
  if (hasSocialStudies === hasRevolutionHistory) return undefined;
  return hasSocialStudies ? 'socialStudies' : 'revolutionHistory';
}

export function getExamSocialSubjectVariant(code: string, name: string): ExamSocialSubjectVariant | undefined {
  const fromName = getExamSocialSubjectVariantFromLabel(name);
  if (fromName) return fromName;
  const normalizedCode = normalize(code).replace(/\s/g, '');
  if (['sos', 'sosyal', 'sosyalbilgiler', 'social', 'socialstudies'].includes(normalizedCode)) {
    return 'socialStudies';
  }
  if (['ink', 'inkilap', 'inkilaptarihi', 'tcink', 'revolution', 'revolutionhistory'].includes(normalizedCode)) {
    return 'revolutionHistory';
  }
  return undefined;
}

export function getExamSubjectKey(code: string, name: string): ExamSubjectKey | undefined {
  const normalizedCode = normalize(code).replace(/\s/g, '');
  const normalizedName = normalize(name);
  return (Object.keys(subjectAliases) as ExamSubjectKey[]).find((key) => {
    const aliases = subjectAliases[key];
    return aliases.codes.includes(normalizedCode)
      || aliases.names.some((alias) => normalizedName.includes(normalize(alias)));
  });
}
