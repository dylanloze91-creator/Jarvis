/**
 * Installateur du Jarvis d'essai de l'équipe, à partir de celui de la Live (`electron-builder.yml`,
 * inchangé). Autre nom, autre identifiant, autre dossier : il s'installe à côté de la Live et de
 * l'ancien « Jarvis Test » 5.1.0, sans les fermer ni les remplacer.
 */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('js-yaml');

const live = load(readFileSync(join(__dirname, '../electron-builder.yml'), 'utf8'));

module.exports = {
  ...live,
  appId: 'com.thedexios.jarvis.equipe',
  productName: 'Jarvis Test Equipe',
  directories: { ...live.directories, output: 'release-test' },
  compression: 'normal',
  extraMetadata: { ...live.extraMetadata, name: 'jarvis-test-equipe', productName: 'Jarvis Test Equipe', jarvisEssai: true },
  win: { ...live.win, artifactName: 'Jarvis-Test-Equipe-Setup-${version}.${ext}' },
  // Pas d'icône sur le bureau de Dylan, et rien ne s'ouvre sur l'écran pendant une installation faite par l'équipe.
  nsis: { ...live.nsis, shortcutName: 'Jarvis Test Equipe', createDesktopShortcut: false, runAfterFinish: false, differentialPackage: false },
  // Aucune adresse de mise à jour : il ne doit jamais prendre celle de la Live.
  publish: null,
};
