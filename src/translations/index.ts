import { en, type TranslationDict } from './en';
import { so } from './so';

export type Language = 'en' | 'so';

export const translations: Record<Language, TranslationDict> = { en, so };
