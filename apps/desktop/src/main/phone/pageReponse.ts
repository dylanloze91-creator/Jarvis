/**
 * La petite page ouverte depuis une notification ntfy (outils manquants, lot 6) : une question, « Oui »,
 * « Non ». Aucun script. « Oui » ne lance rien : la page de Jarvis ouvrira la carte.
 */
import type { ServerResponse } from 'node:http';
import { ANSWER_API_PREFIX } from '@jarvis/core';

const POLICY = "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const TOO_LATE = 'Cette question n’attend plus de réponse. Si tu veux toujours lancer la suite, dis-le à Jarvis.';

const escape = (text: string): string => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const page = (body: string): string => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Jarvis</title>
<link rel="stylesheet" href="/app.css">
</head>
<body>
<main class="pair">
<h1>Jarvis</h1>
${body}
</main>
</body>
</html>
`;

export interface AnswerPage {
  status: number;
  html: string;
}

/** `question` nulle : jeton faux, déjà utilisé ou trop vieux. */
export function askPage(question: string | null, token: string): AnswerPage {
  if (question === null) return { status: 410, html: page(`<p class="lead">${TOO_LATE}</p>`) };
  return {
    status: 200,
    html: page(`<p class="lead">${escape(question)}</p>
<form class="pair-form" method="post" action="${ANSWER_API_PREFIX}${escape(token)}">
<button name="r" value="oui">Oui</button>
<button name="r" value="non" class="ghost">Non</button>
</form>`),
  };
}

export function answeredPage(reply: 'oui' | 'non' | null): AnswerPage {
  if (!reply) return askPage(null, '');
  const text = reply === 'oui' ? 'C’est noté. Ouvre maintenant Jarvis depuis son icône : la carte à valider t’y attend. Rien n’est lancé avant.' : 'C’est noté : rien n’est lancé.';
  return { status: 200, html: page(`<p class="lead">${text}</p>`) };
}

export function sendAnswerPage(res: ServerResponse, { status, html }: AnswerPage): void {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': POLICY });
  res.end(html);
}
