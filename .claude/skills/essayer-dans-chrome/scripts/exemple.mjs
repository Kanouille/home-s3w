// Scénario d'exemple : passer à pied, avancer, vérifier que la position a changé.

const cube = { id: 'mur', type: 'block', title: '', fields: {}, tags: [] };

/** Document de départ. Absent : un espace vide. */
export const document = {
  format: 'seuil',
  version: 1,
  homeId: 'home',
  items: { mur: cube },
  terms: {},
  placements: {
    p1: { id: 'p1', placeId: 'home', target: { kind: 'item', id: 'mur' }, kind: 'instance', cell: [2.5, 0, 1], size: [4, 2.5, 0.1] },
  },
  places: {
    home: { id: 'home', name: 'Accueil', tags: [], placementIds: ['p1'], grid: { width: 9, depth: 9, levels: 3 } },
  },
};

export default async function (p) {
  await p.shot('01-ensemble');
  await p.menu();
  await p.button('À pied');
  await p.sleep(2000);
  await p.shot('02-a-pied');
  const before = (await p.pose('home')).walk;
  await p.hold('z', 600);
  const after = (await p.pose('home')).walk;
  p.check('le lieu retient la vue à pied', (await p.doc()).places.home.navigation === 'walk');
  p.check('Z fait avancer', JSON.stringify(before.eye) !== JSON.stringify(after.eye));
}
