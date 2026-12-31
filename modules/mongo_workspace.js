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

  // The distinct command requires a field name in place of the query. The options are the filter.
  if (cmd === 'distinct' && typeof params.query !== 'string') {
    throw new Error('The distinct command requires a field name as query');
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

    return Array.isArray(response) ? response.slice(0, MAX_DOCS) : response;

  } finally {

    // Ensures that the client will close after results are materialized or on error.
    await client.close();
  }

}
