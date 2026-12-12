import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { parseEnv } from '../src/config/env.js';
import errorHandler from '../src/middleware/errorHandler.js';
import validate from '../src/middleware/validate.js';

describe('Validation, Error Envelope, and Env Config', () => {
  test('validate(schema) returns 422 with field-level details on invalid payload', async () => {
    const testApp = express();
    testApp.use(express.json());

    const schema = z.object({
      body: z.object({
        email: z.string().email('Must be a valid email'),
        age: z.number().int().min(13, 'Must be at least 13'),
      }),
      query: z.object({
        page: z.coerce.number().int().min(1).optional(),
      }),
    });

    testApp.post('/test-validate', validate(schema), (req, res) => {
      res.json({ success: true, data: req.body });
    });
    testApp.use(errorHandler);

    const res = await request(testApp)
      .post('/test-validate?page=0')
      .send({ email: 'not-an-email', age: 10 });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('Validation failed');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          location: 'body',
          field: 'email',
          message: 'Must be a valid email',
        }),
        expect.objectContaining({
          location: 'body',
          field: 'age',
          message: 'Must be at least 13',
        }),
        expect.objectContaining({
          location: 'query',
          field: 'page',
        }),
      ]),
    );
  });

  test('parseEnv throws readable error listing missing required environment variables', () => {
    expect(() =>
      parseEnv({
        PORT: '5000',
        NODE_ENV: 'development',
      }),
    ).toThrow(/MONGO_URI.*CLIENT_URL/s);
  });
});
