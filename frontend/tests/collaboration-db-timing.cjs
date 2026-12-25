/* eslint-disable @typescript-eslint/no-require-imports */
// Test-only instrumentation. Never records query arguments or document data.
const path = require('node:path');
const driver = require(require.resolve('mongodb', { paths: [path.resolve(__dirname, '../../backend/node_modules/mongoose')] }));
for (const name of ['countDocuments','insertOne','findOne','findOneAndUpdate','replaceOne','updateOne','deleteOne']) {
  const original = driver.Collection.prototype[name];
  if (!original) continue;
  driver.Collection.prototype[name] = async function(...args) {
    if (!this.collectionName.startsWith('collaboration_')) return original.apply(this,args);
    const start = performance.now();
    try { return await original.apply(this,args); }
    finally { console.log('COLLAB_DB_TIMING', this.collectionName, name, Math.round(performance.now()-start)+'ms'); }
  };
}
