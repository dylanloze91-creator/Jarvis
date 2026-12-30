import { THREE, toile, hasard } from './outils.js';

function repeter(t, x, y) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  return t;
}

/** Lames de bois clair, veines et joints. */
export function bois(teinte, lames, graine, rx = 1, ry = 1) {
  const alea = hasard(graine);
  const t = toile(1024, 1024, (c, L, H) => {
    const h = H / lames;
    for (let i = 0; i < lames; i++) {
      let x = -alea() * L * 0.5;
      while (x < L) {
        const long = L * (0.35 + alea() * 0.5);
        const clair = (alea() - 0.5) * 9;
        c.fillStyle = `hsl(${teinte[0]} ${teinte[1]}% ${teinte[2] + clair}%)`;
        c.fillRect(x, i * h, long, h);
        for (let v = 0; v < 14; v++) {
          c.strokeStyle = `hsla(${teinte[0] - 4} ${teinte[1]}% ${teinte[2] - 16}% / ${0.08 + alea() * 0.14})`;
          c.lineWidth = 0.8 + alea() * 2.2;
          const y = i * h + alea() * h;
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(
            x + long * 0.3, y + (alea() - 0.5) * 12,
            x + long * 0.6, y + (alea() - 0.5) * 12,
            x + long, y + (alea() - 0.5) * 6,
          );
          c.stroke();
        }
        c.fillStyle = 'rgba(40,20,8,0.45)';
        c.fillRect(x, i * h, 3, h);
        x += long;
      }
      c.fillStyle = 'rgba(40,20,8,0.4)';
      c.fillRect(0, i * h, L, 2.5);
    }
  });
  return repeter(t, rx, ry);
}

export function tissu(fond, trait, graine, rx = 1, ry = 1) {
  const alea = hasard(graine);
  const t = toile(512, 512, (c, L, H) => {
    c.fillStyle = fond;
    c.fillRect(0, 0, L, H);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = alea() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      c.fillRect(alea() * L, alea() * H, 3, 3);
    }
    c.strokeStyle = trait;
    c.lineWidth = 6;
    c.strokeRect(26, 26, L - 52, H - 52);
    c.lineWidth = 2;
    c.strokeRect(42, 42, L - 84, H - 84);
  });
  return repeter(t, rx, ry);
}

export function pierre(graine) {
  const alea = hasard(graine);
  return toile(512, 768, (c, L, H) => {
    c.fillStyle = '#23262b';
    c.fillRect(0, 0, L, H);
    let y = 0;
    while (y < H) {
      const h = 46 + alea() * 34;
      let x = -alea() * 60;
      while (x < L) {
        const l = 70 + alea() * 110;
        c.fillStyle = `hsl(${215 + alea() * 20} ${5 + alea() * 6}% ${30 + alea() * 18}%)`;
        c.beginPath();
        c.roundRect(x + 4, y + 4, l - 8, h - 8, 12);
        c.fill();
        x += l;
      }
      y += h;
    }
  });
}

/** Écran holographique : lignes de code, courbes ou liste. Des formes, aucun texte inventé. */
export function hologramme(genre, graine) {
  const alea = hasard(graine);
  return toile(512, 320, (c, L, H) => {
    c.fillStyle = 'rgba(0,104,158,0.78)';
    c.beginPath();
    c.roundRect(6, 6, L - 12, H - 12, 22);
    c.fill();
    c.strokeStyle = 'rgba(120,210,255,0.95)';
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = 'rgba(160,230,255,0.95)';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(34 + i * 24, 34, 6, 0, 7);
      c.fill();
    }
    c.fillRect(120, 30, 110 + alea() * 90, 9);
    c.fillStyle = 'rgba(120,200,255,0.35)';
    c.fillRect(20, 56, L - 40, 3);
    if (genre === 'code') {
      for (let i = 0; i < 10; i++) {
        let x = 34 + [0, 24, 48, 24][Math.floor(alea() * 4)];
        for (let m = 0; m < 4 && x < L - 90; m++) {
          const l = 24 + alea() * 90;
          c.fillStyle = ['#8fe3ff', '#d9f6ff', '#5fb4ff', '#7ff0d4'][Math.floor(alea() * 4)];
          c.fillRect(x, 78 + i * 22, l, 9);
          x += l + 12;
        }
      }
    } else if (genre === 'courbe') {
      for (let i = 0; i < 9; i++) {
        const h = 30 + alea() * 90;
        c.fillStyle = 'rgba(110,200,255,0.75)';
        c.fillRect(40 + i * 30, 280 - h, 18, h);
      }
      c.strokeStyle = '#c9f4ff';
      c.lineWidth = 5;
      c.beginPath();
      for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo'](40 + i * 52, 140 - alea() * 60);
      c.stroke();
      c.lineWidth = 16;
      c.beginPath();
      c.arc(400, 225, 46, -1.6, 2.6);
      c.stroke();
    } else {
      for (let i = 0; i < 6; i++) {
        c.strokeStyle = '#a5ecff';
        c.lineWidth = 4;
        c.strokeRect(36, 80 + i * 36, 20, 20);
        if (i < 3) {
          c.beginPath();
          c.moveTo(39, 90 + i * 36);
          c.lineTo(46, 97 + i * 36);
          c.lineTo(60, 76 + i * 36);
          c.stroke();
        }
        c.fillStyle = 'rgba(180,232,255,0.85)';
        c.fillRect(76, 85 + i * 36, 140 + alea() * 250, 10);
      }
    }
  });
}
