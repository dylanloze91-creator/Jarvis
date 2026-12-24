import { describe, expect, it, vi } from 'vitest';
import { checkPage } from './pages.js';

const PUBLIC = [{ address: '93.184.216.34' }];
const html = (title: string) => new Response(`<html><head><title>${title}</title></head><body>Bonjour</body></html>`, { status: 200, headers: { 'content-type': 'text/html' } });
const unknown = (): never => {
  throw Object.assign(new Error('introuvable'), { code: 'ENOTFOUND' });
};

describe('regarder une adresse avant de l’ouvrir', () => {
  it('une page publique, avec son titre', async () => {
    const fetchImpl = vi.fn(async () => html('L&#39;actualit&eacute; - Journal')) as unknown as typeof fetch;
    expect(await checkPage('https://journal.example/', { lookup: async () => PUBLIC, fetchImpl })).toMatchObject({ ok: true, title: expect.stringContaining('Journal') });
  });

  it.each(['http://127.0.0.1:53130/', 'http://localhost/', 'http://10.0.0.4/', 'http://imprimante.local/', 'http://[::1]/', 'file:///C:/x', 'http://169.254.1.1/'])(
    'refuse « %s » sans rien demander au réseau',
    async (url) => {
      const lookup = vi.fn(async () => PUBLIC);
      const fetchImpl = vi.fn() as unknown as typeof fetch;
      expect(await checkPage(url, { lookup, fetchImpl })).toMatchObject({ ok: false, why: 'privee' });
      expect(lookup).not.toHaveBeenCalled();
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it('refuse un nom public qui mène au réseau de la maison, et une redirection vers lui', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://10.0.0.1/' } })) as unknown as typeof fetch;
    expect(await checkPage('https://piege.example/', { lookup: async () => [{ address: '10.0.0.9' }], fetchImpl })).toMatchObject({ ok: false, why: 'privee' });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await checkPage('https://piege.example/', { lookup: async () => PUBLIC, fetchImpl })).toMatchObject({ ok: false, why: 'privee' });
  });

  it('un site qui n’existe pas, et le PC hors ligne, ne sont pas confondus', async () => {
    const online = async (name: string) => (name === 'www.google.com' ? PUBLIC : unknown());
    expect(await checkPage('https://nexistepas.example/', { lookup: online })).toMatchObject({ ok: false, why: 'introuvable' });
    expect(await checkPage('https://journal.example/', { lookup: async () => unknown() })).toMatchObject({ ok: false, why: 'hors-ligne' });
  });

  it('une page absente est dite ; un site lent ou qui refuse les robots est ouvert quand même', async () => {
    const answer = (status: number) => vi.fn(async () => new Response('non', { status })) as unknown as typeof fetch;
    expect(await checkPage('https://journal.example/rien', { lookup: async () => PUBLIC, fetchImpl: answer(404) })).toMatchObject({ ok: false, why: 'absente' });
    expect(await checkPage('https://boutique.example/', { lookup: async () => PUBLIC, fetchImpl: answer(403) })).toEqual({ ok: true });
    const broken = vi.fn(async () => {
      throw new DOMException('Timeout', 'TimeoutError');
    }) as unknown as typeof fetch;
    expect(await checkPage('https://lent.example/', { lookup: async () => PUBLIC, fetchImpl: broken })).toEqual({ ok: true });
  });
});
