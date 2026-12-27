/**
 * Sets up the texts of the pages people can open. They are English, and each text stands next to its name in the page.
 * The translations in i18n.ts belong to the earlier Studio. They are over 1 MB, so they must not be imported here.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

i18n.use(initReactI18next).init({
  resources: { en: { translation: {} } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes values
});
