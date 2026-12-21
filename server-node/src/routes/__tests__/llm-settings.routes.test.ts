import { describe, it, expect } from 'vitest';
import router from '../llm-settings.routes';

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

describe('rotas de /llm-settings', () => {
  it('expõe o contrato da spec', () => {
    const routes = (router.stack as Layer[]).flatMap((layer) =>
      layer.route
        ? Object.keys(layer.route.methods).map((m) => `${m.toUpperCase()} ${layer.route!.path}`)
        : [],
    );
    expect(routes).toEqual([
      'GET /',
      'PUT /active',
      'PUT /providers/:id',
      'PUT /providers/:id/key',
      'DELETE /providers/:id/key',
      'POST /providers/:id/test',
    ]);
  });
});
