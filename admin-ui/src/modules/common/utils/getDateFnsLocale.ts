import type { Locale } from 'date-fns';
import { de } from 'date-fns/locale/de';

/** The date-fns locale of an Admin UI language, date-fns falls back to English. */
const getDateFnsLocale = (uiLocale: string): Locale | undefined =>
  uiLocale.startsWith('de') ? de : undefined;

export default getDateFnsLocale;
