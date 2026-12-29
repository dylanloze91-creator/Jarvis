/** Deux notes douces, faites ici : aucun fichier de son. */
let contexte = null;

export async function sonner() {
  try {
    contexte ??= new AudioContext();
    if (contexte.state === 'suspended') await contexte.resume();
  } catch {
    return false; // pas de sortie de son
  }
  const debut = contexte.currentTime + 0.05;
  for (const [note, quand] of [[659.25, 0], [987.77, 0.17]]) {
    const volume = contexte.createGain();
    volume.gain.setValueAtTime(0, debut + quand);
    volume.gain.linearRampToValueAtTime(0.16, debut + quand + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0008, debut + quand + 1.1);
    volume.connect(contexte.destination);
    for (const [rapport, part] of [[1, 1], [2.0, 0.22]]) {
      const onde = contexte.createOscillator();
      const dose = contexte.createGain();
      onde.frequency.value = note * rapport;
      dose.gain.value = part;
      onde.connect(dose).connect(volume);
      onde.start(debut + quand);
      onde.stop(debut + quand + 1.2);
    }
  }
  // Rendre la sortie de son au PC dès que la note est finie.
  setTimeout(() => contexte.suspend().catch(() => {}), 2000);
  return true;
}
