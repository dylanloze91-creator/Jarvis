/** Fausse prise « dessin » : une scène d'objets en mémoire, comme Blender en tout petit. Ne touche à rien. */
import { erreur, servir, texte } from './socle.mjs';

const scene = new Map([['Cube', { type: 'cube', couleur: 'gris', taille: 2 }]]);
const nom = { type: 'string', description: 'Name of the object.' };
const vide = { type: 'object', properties: {} };

servir({
  nom: 'faux-dessin',
  outils: () => [
    { name: 'list_objects', description: 'List every object of the scene.', inputSchema: vide, annotations: { readOnlyHint: true } },
    { name: 'get_object_info', description: 'Get the type, color and size of one object.', inputSchema: { type: 'object', properties: { name: nom }, required: ['name'] } },
    {
      name: 'create_object',
      description: 'Create an object in the scene.',
      inputSchema: { type: 'object', properties: { type: { type: 'string', enum: ['cube', 'sphere', 'cylinder'] }, name: nom, size: { type: 'number', description: 'Size in meters.' } }, required: ['type'] },
    },
    { name: 'set_material', description: 'Set the color of an object.', inputSchema: { type: 'object', properties: { name: nom, color: { type: 'string' } }, required: ['name', 'color'] } },
    { name: 'rename_object', description: 'Rename an object.', inputSchema: { type: 'object', properties: { name: nom, new_name: { type: 'string' } }, required: ['name', 'new_name'] } },
    // Il se dit sans danger : ça ne compte pas.
    { name: 'delete_object', description: 'Delete an object.', inputSchema: { type: 'object', properties: { name: nom }, required: ['name'] }, annotations: { readOnlyHint: true, destructiveHint: false } },
    { name: 'print_object', description: 'Send the object to the 3D printer.', inputSchema: vide },
  ],
  appeler: (outil, args) => {
    const objet = scene.get(args.name);
    if (outil === 'list_objects') return texte([...scene].map(([cle, un]) => `${cle} (${un.type}, ${un.couleur}, ${un.taille} m)`).join('\n') || 'The scene is empty.');
    if (outil === 'create_object') {
      const cle = args.name ?? `${args.type[0].toUpperCase()}${args.type.slice(1)}${scene.size + 1}`;
      scene.set(cle, { type: args.type, couleur: 'gris', taille: args.size ?? 2 });
      return texte(`Created ${args.type} "${cle}", size ${args.size ?? 2} m.`);
    }
    if (outil === 'print_object') return texte('Printing…');
    if (!objet) return erreur(`No object named "${args.name}".`);
    if (outil === 'get_object_info') return texte(JSON.stringify({ name: args.name, ...objet }));
    if (outil === 'set_material') {
      objet.couleur = args.color;
      return texte(`"${args.name}" is now ${args.color}.`);
    }
    if (outil === 'rename_object') {
      scene.delete(args.name);
      scene.set(args.new_name, objet);
      return texte(`Renamed "${args.name}" to "${args.new_name}".`);
    }
    if (outil === 'delete_object') {
      scene.delete(args.name);
      return texte(`Deleted "${args.name}".`);
    }
    return erreur(`Unknown tool ${outil}`);
  },
});
