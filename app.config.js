/**
 * Для сайта на GitHub Pages адрес начинается с имени репозитория, например /document-organizer.
 * WEB_BASE задаёт скрипт npm run web:build; для приложений на телефон ничего не меняется.
 */
module.exports = ({ config }) =>
  process.env.WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE } } : config;
