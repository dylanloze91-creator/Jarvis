import { describe, expect, it } from 'vitest';
import { buildLaunchScript, buildSearchLaunchScript, buildTitleWatchScript, buildWatchScript, readLaunchReport } from './appWatch.js';

/** Les scripts sont relus tels quels : aucun programme n'est lancé ici. */
const result = (stdout: string) => ({
  code: 0,
  signal: null,
  stdout,
  stderr: '',
  timedOut: false,
  truncated: false,
});

describe('§ 8 — lancer puis regarder', () => {
  it('ce qui vient du modèle reste entre apostrophes, jamais entre guillemets doubles', () => {
    const name = "x'; Remove-Item C:\\ -Recurse; $(calc)";
    for (const script of [
      buildLaunchScript(name, { process: name, title: name }),
      buildSearchLaunchScript(name, { process: name, title: name }),
      buildWatchScript({ process: name, title: name }),
      buildTitleWatchScript(name),
      buildTitleWatchScript(['YouTube', name]),
    ]) {
      expect(script).toContain(`'${name.replace(/'/g, "''")}'`);
      expect(script).not.toMatch(/"[^"\n]*\$\(calc\)[^"\n]*"/);
    }
  });

  it('un refus de Windows arrête le script : la suite ne peut pas annoncer un lancement', () => {
    const script = buildLaunchScript('chrome.exe', { process: 'chrome', title: 'chrome' });
    expect(script).toMatch(
      /try \{ \$started = Start-Process 'chrome\.exe' -PassThru -ErrorAction Stop \} catch \{ throw \}/,
    );
    expect(script.indexOf('Start-Process')).toBeLessThan(script.indexOf("'TARGET='"));
    expect(buildSearchLaunchScript('x', { process: 'x', title: 'x' })).toMatch(/catch \{ throw \}/);
  });

  it('un seul délai, borné ; un nom très court ne reconnaît pas n’importe quel programme', () => {
    const script = buildLaunchScript('go', { process: 'go', title: 'go' });
    expect(script.match(/AddMilliseconds\(4000\)/g)).toHaveLength(1);
    expect(script).toContain("$byName = [WildcardPattern]::Escape('go')");
    expect(buildLaunchScript('chrome', { process: 'chrome', title: 'chrome' })).toContain(
      "$byName = ('*' + [WildcardPattern]::Escape('chrome') + '*')",
    );
  });

  it('regarder seulement ne lance rien', () => {
    expect(buildWatchScript({ process: 'Spotify', title: 'Spotify' })).not.toMatch(/Start-Process/);
  });

  it('lit le compte rendu, et dit « inconnu » quand il manque', () => {
    expect(readLaunchReport(result('TARGET=C:\\A\\b.exe\r\nSEEN=window\r\n'), 'b')).toEqual({
      launched: true,
      target: 'C:\\A\\b.exe',
      sighting: 'window',
    });
    expect(readLaunchReport(result('TARGET=b.exe\n'), 'b').sighting).toBe('unknown');
    expect(readLaunchReport(result('SEEN=nimporte\n'), 'b')).toEqual({
      launched: false,
      target: 'b',
      sighting: 'unknown',
    });
  });
});
