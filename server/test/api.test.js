import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('API HTTP', () => {
  it('GET /api/salud responde ok', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('POST /api/calculo/derivada respeta la precisión del request', async () => {
    const res = await request(app)
      .post('/api/calculo/derivada')
      .send({ expresion: 'sin(x)', punto: '1', precision: 40 });
    expect(res.status).toBe(200);
    expect(res.body.valorExacto).toMatch(/cos/);
    // cos(1) = 0.5403023058681397174009366074429766037323...
    expect(res.body.valorNumerico.startsWith('0.540302305868139717400936607442976')).toBe(true);
  });

  it('expresión inválida devuelve 400 con mensaje claro, no 500', async () => {
    const res = await request(app)
      .post('/api/calculo/derivada')
      .send({ expresion: 'x +* 2' });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error).toMatch(/inválida/i);
  });

  it('precisión fuera de rango devuelve 400', async () => {
    const res = await request(app)
      .post('/api/calculo/evaluar')
      .send({ expresion: '1+1', precision: 100000 });
    expect(res.status).toBe(400);
  });

  it('POST /api/metodos/raiz con método newton devuelve historial', async () => {
    const res = await request(app)
      .post('/api/metodos/raiz')
      .send({ metodo: 'newton', expresion: 'x^2 - 2', x0: '1', precision: 40 });
    expect(res.status).toBe(200);
    expect(res.body.datos.convergio).toBe(true);
    expect(res.body.datos.historial.length).toBeGreaterThan(0);
  });

  it('dos requests con precisiones distintas no se contaminan', async () => {
    const [res10, res60] = await Promise.all([
      request(app).post('/api/calculo/evaluar').send({ expresion: '1/3', precision: 10 }),
      request(app).post('/api/calculo/evaluar').send({ expresion: '1/3', precision: 60 }),
    ]);
    expect(res10.body.valorNumerico).toBe('0.3333333333');
    expect(res60.body.valorNumerico.length).toBeGreaterThan(55);
  });
});
