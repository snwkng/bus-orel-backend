import { Model, QueryFilter } from 'mongoose';

// транслит кириллицы в латиницу для ЧПУ (slug)
const CYRILLIC_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'j',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[а-яё]/g, (char) => CYRILLIC_MAP[char] ?? char)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

// уникальный slug из названия: при совпадении добавляет суффикс -2, -3, ...
export const generateUniqueSlug = async <T>(
  model: Model<T>,
  name: string,
): Promise<string> => {
  const base = slugify(name) || 'item';
  let candidate = base;
  let counter = 2;
  while (await model.exists({ slug: candidate } as QueryFilter<T>).exec()) {
    candidate = `${base}-${counter++}`;
  }
  return candidate;
};
