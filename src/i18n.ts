export type Lang = 'de' | 'en';
let lang: Lang = 'de';
export const getLang = () => lang;
export const setLang = (l: Lang) => { lang = l; };
/** Text in der gewählten Sprache. */
export const L = (de: string, en: string) => (lang === 'en' ? en : de);
