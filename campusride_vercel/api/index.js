const { handleRequest, ensureReady } = require('../server');

module.exports = async function handler(req, res) {
  try {
    await ensureReady();
    return await handleRequest(req, res);
  } catch (err) {
    console.error('[CampusRide Vercel Error]', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message || 'Server error' }));
    }
  }
};
