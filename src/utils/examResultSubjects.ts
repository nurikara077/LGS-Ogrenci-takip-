import type {ExamSubjectKey} from '../types';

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

export function getExamSubjectKey(code: string, name: string): ExamSubjectKey | undefined {
  const normalizedCode = normalize(code).replace(/\s/g, '');
  const normalizedName = normalize(name);
  return (Object.keys(subjectAliases) as ExamSubjectKey[]).find((key) => {
    const aliases = subjectAliases[key];
    return aliases.codes.includes(normalizedCode)
      || aliases.names.some((alias) => normalizedName.includes(normalize(alias)));
  });
}
