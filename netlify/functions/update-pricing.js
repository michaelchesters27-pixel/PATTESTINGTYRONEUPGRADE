exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '{}' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  try {
    const body = JSON.parse(event.body || '{}');
    const password = body.password || '';
    const pricing = body.pricing || {};
    if (!process.env.ADMIN_PASSWORD) return { statusCode: 500, headers, body: JSON.stringify({ error: 'ADMIN_PASSWORD is not set in Netlify environment variables' }) };
    if (password !== process.env.ADMIN_PASSWORD) return { statusCode: 401, headers, body: JSON.stringify({ error: 'Wrong admin password' }) };
    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;
    const token = process.env.GITHUB_TOKEN;
    const branch = process.env.GITHUB_BRANCH || 'main';
    if (!owner || !repo || !token) return { statusCode: 500, headers, body: JSON.stringify({ error: 'GITHUB_OWNER, GITHUB_REPO or GITHUB_TOKEN is missing' }) };
    const clean = {
      baseItems: Math.max(1, Number(pricing.baseItems || 20)),
      basePrice: Math.max(0, Number(pricing.basePrice || 85)),
      extraItemPrice: Math.max(0, Number(pricing.extraItemPrice || 2)),
      outOfHoursCharge: Math.max(0, Number(pricing.outOfHoursCharge || 30)),
      pricingNote: String(pricing.pricingNote || '').slice(0, 500),
      noticeText: String(pricing.noticeText || '').slice(0, 250),
      locations: Array.isArray(pricing.locations) ? pricing.locations : []
    };
    const path = 'pricing.json';
    const api = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`;
    const getRes = await fetch(api, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'pat-testing-tyrone-admin' } });
    const current = await getRes.json();
    if (!getRes.ok) return { statusCode: 500, headers, body: JSON.stringify({ error: current.message || 'Could not read pricing.json from GitHub' }) };
    const content = Buffer.from(JSON.stringify(clean, null, 2) + '\n', 'utf8').toString('base64');
    const putRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'pat-testing-tyrone-admin' },
      body: JSON.stringify({ message: 'Update PAT Testing Tyrone pricing', content, sha: current.sha, branch })
    });
    const updated = await putRes.json();
    if (!putRes.ok) return { statusCode: 500, headers, body: JSON.stringify({ error: updated.message || 'Could not update GitHub' }) };
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, message: 'Pricing updated', commit: updated.commit && updated.commit.sha }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message || 'Server error' }) };
  }
};
