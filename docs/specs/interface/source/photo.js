// La page des photos et des films : elle dessine une image à une seconde précise, toujours la même.
import { monter, ECRANS, STYLES } from './page.js';
let x = null;
window.ECRANS = ECRANS; window.STYLES = STYLES;
window.ouvrir = (o) => { x?.jeter(); x = monter(document.getElementById('hote'), o); };
window.image = (t, dt, m) => { if (m) x.vers(m); x.image(t, dt); };
window.poser = (m, t, n = 12) => { x.d_un_coup(m); for (let i = n; i >= 0; i--) x.image(t - i / 24, 1 / 24); };
