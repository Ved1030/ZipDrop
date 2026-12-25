// Local integration fixture. Never mount this server in production.
const http = require('node:http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createCollaboration, mongoStore } = require('./workspaces');

async function startFixture(port = 0) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test environment required.');
  process.env.ENCRYPTION_MASTER_KEY ||= require('node:crypto').randomBytes(32).toString('base64');
  process.env.COLLABORATION_ENABLED = 'true';
  const mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongo.getUri());
  const collab = createCollaboration({ store: mongoStore(mongoose.connection) });
  const app = express();
  app.use(cors({ origin: (origin, callback) => callback(null, !origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) }));
  app.use('/api/collaboration', collab.router);
  const server = http.createServer(app);
  collab.attach(server);
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  return { port: server.address().port, async close() {
    collab.close();
    await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
  } };
}
module.exports = { startFixture };
if (require.main === module) {
  startFixture(Number(process.env.PORT || 5517)).then(fixture => {
    console.log('Collaboration test fixture listening on', fixture.port);
    const stop = async () => { await fixture.close(); process.exit(0); };
    process.on('SIGINT', stop); process.on('SIGTERM', stop);
  }).catch(error => { console.error(error.message); process.exit(1); });
}
