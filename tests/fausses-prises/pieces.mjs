/** Fausse prise « pièces » : un second logiciel, d'une autre forme (documents, cotes, plusieurs pages d'outils). */
import { servir, texte } from './socle.mjs';

const documents = { Support: [{ nom: 'Plaque', mm: [80, 50, 4] }] };
const chaine = { type: 'string' };

servir({
  nom: 'fausses-pieces',
  version: '0.3.1',
  parPage: 2,
  outils: () => [
    { name: 'listDocuments', description: 'List the open documents.', inputSchema: { type: 'object', properties: {} } },
    { name: 'getParts', description: 'Get the parts of a document.', inputSchema: { type: 'object', properties: { document: chaine }, required: ['document'] } },
    {
      name: 'addBox',
      description: 'Add a box to a document. Sizes in millimeters.',
      inputSchema: { type: 'object', properties: { document: chaine, name: chaine, size: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 } }, required: ['document', 'name', 'size'] },
    },
  ],
  appeler: (outil, args) => {
    if (outil === 'listDocuments') return { content: [], structuredContent: { documents: Object.keys(documents) } };
    const pieces = (documents[args.document] ??= []);
    if (outil === 'getParts') return texte(JSON.stringify(pieces));
    pieces.push({ nom: args.name, mm: args.size });
    return texte(`Box ${args.name} added: ${args.size.join(' x ')} mm.`);
  },
});
