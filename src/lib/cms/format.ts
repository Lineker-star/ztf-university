/** Number format per site language (Latin digits everywhere). Safe for client components. */
export function numberLocale(locale: string): string {
  return locale === 'fr' ? 'fr-FR' : locale === 'en' ? 'en-US' : `${locale}-u-nu-latn`;
}
