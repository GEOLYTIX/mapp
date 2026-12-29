const { MongoClient } = require('mongodb');

const ALLOWED_COMMANDS = new Set(['findOne', 'find', 'countDocuments', 'distinct']);
const MAX_DOCS = 1000;

module.exports = async req => {

  if (!process.env.MONGODB) return;

  const params = req?.params || {};
  const cmd = params.cmd || 'findOne';

  if (!ALLOWED_COMMANDS.has(cmd)) {
    throw new Error(`Unsupported MongoDB command: ${cmd}`);
  }

  if (!params.db || typeof params.db !== 'string') {
    throw new Error('Missing MongoDB database name');
  }

  if (!params.collection || typeof params.collection !== 'string') {
    throw new Error('Missing MongoDB collection name');
  }

  const client = new MongoClient(process.env.MONGODB);

  try {

    const db = client.db(params.db);
    const collection = db.collection(params.collection);
    const response = await collection[cmd](params.query, params.options, params.lang);

    if (response && typeof response.toArray === 'function') {
      // A limit of 0 is unlimited, and a negative limit is a single batch.
      const limit = Math.abs(Number(params.options?.limit)) || MAX_DOCS;
      response.limit(Math.min(limit, MAX_DOCS));
      return await response.toArray();
    }

    return response;

  } finally {

    // Ensures that the client will close after results are materialized or on error.
    await client.close();
  }

}
