/**
 * Une fausse lumière Elgato, pour les essais : un vrai serveur HTTP sur la boucle locale, qui répond
 * comme une vraie lampe (`GET` et `PUT /elgato/lights`, `POST /elgato/identify`). Noms inventés.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FoundLight } from '@jarvis/core';

export interface FakeLight {
  on: number;
  brightness: number;
  hue?: number;
  saturation?: number;
  temperature?: number;
}

export class FakeElgato {
  light: FakeLight = { on: 0, brightness: 50, hue: 0, saturation: 100 };
  /** Les corps reçus par `PUT`, et les clignotements demandés. */
  readonly orders: Record<string, number>[] = [];
  blinks = 0;
  /** `ignore` : accepte l'ordre sans changer ; `refuse` : erreur 500 ; `coupe` : ne se relit plus après l'ordre. */
  trouble: 'ignore' | 'refuse' | 'coupe' | null = null;
  private cut = false;
  private server: Server | null = null;

  constructor(readonly id: string) {}

  async start(): Promise<FoundLight> {
    this.server = createServer((request, response) => {
      void this.answer(request).then(({ status, body }) => {
        if (status === 0) {
          request.socket.destroy();
          return;
        }
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(body === undefined ? '' : JSON.stringify(body));
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve));
    return { id: this.id, address: '127.0.0.1', port: (this.server.address() as AddressInfo).port };
  }

  private async answer(request: IncomingMessage): Promise<{ status: number; body?: unknown }> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    if (this.cut) return { status: 0 };
    if (request.method === 'POST' && request.url === '/elgato/identify') {
      this.blinks += 1;
      return { status: 200 };
    }
    if (request.url !== '/elgato/lights') return { status: 404 };
    if (request.method === 'PUT') {
      if (this.trouble === 'refuse') return { status: 500 };
      const order = (JSON.parse(Buffer.concat(chunks).toString('utf8')) as { lights: Record<string, number>[] }).lights[0]!;
      this.orders.push(order);
      if (this.trouble !== 'ignore') {
        // Une température met la lampe en blanc ; une teinte, en couleur.
        if (order.temperature !== undefined) this.light = { on: this.light.on, brightness: this.light.brightness };
        else if (order.hue !== undefined) delete this.light.temperature;
        this.light = { ...this.light, ...order };
      }
      if (this.trouble === 'coupe') this.cut = true;
    }
    return { status: 200, body: { numberOfLights: 1, lights: [this.light] } };
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    if (!server) return;
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
