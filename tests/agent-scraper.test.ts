import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import agentScraperRouter from '../src/routes/agentScraper.js';

describe('Agent Scraper API Route', () => {
  it('returns 400 when urls parameter is missing', async () => {
    const res = await agentScraperRouter.request('/api/scrape-agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    assert.equal(res.status, 400);
    const data = await res.json() as any;
    assert.equal(data.error, 'Please provide an array of URLs to scrape.');
  });

  it('returns 400 when urls is not an array', async () => {
    const res = await agentScraperRouter.request('/api/scrape-agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls: 'https://example.com' }),
    });

    assert.equal(res.status, 400);
    const data = await res.json() as any;
    assert.equal(data.error, 'Please provide an array of URLs to scrape.');
  });

  it('returns 200 with empty agents list when urls array is empty', async () => {
    const res = await agentScraperRouter.request('/api/scrape-agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls: [] }),
    });

    assert.equal(res.status, 200);
    const data = await res.json() as any;
    assert.equal(data.success, true);
    assert.equal(data.count, 0);
    assert.deepEqual(data.agents, []);
  });

  it('rejects requests with 401 when ADMIN_KEY is configured and missing/wrong', async () => {
    const prevKey = process.env.ADMIN_KEY;
    process.env.ADMIN_KEY = 'super-secret-admin-key';
    try {
      const resMissing = await agentScraperRouter.request('/api/scrape-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: [] }),
      });
      assert.equal(resMissing.status, 401);

      const resWrong = await agentScraperRouter.request('/api/scrape-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-key': 'wrong-key' },
        body: JSON.stringify({ urls: [] }),
      });
      assert.equal(resWrong.status, 401);

      const resValid = await agentScraperRouter.request('/api/scrape-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-key': 'super-secret-admin-key' },
        body: JSON.stringify({ urls: [] }),
      });
      assert.equal(resValid.status, 200);
    } finally {
      if (prevKey === undefined) delete process.env.ADMIN_KEY;
      else process.env.ADMIN_KEY = prevKey;
    }
  });
});
