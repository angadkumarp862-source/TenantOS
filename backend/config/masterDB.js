const dns = require('dns');
const mongoose = require('mongoose');
const env = require('./env');

let masterConnection = null;
let connectingPromise = null;

/**
 * On some Windows/ISP networks, Node's default DNS resolver refuses SRV lookups
 * required for mongodb+srv:// Atlas URIs (querySrv ECONNREFUSED).
 * Probe system DNS once and gracefully fall back to public DNS servers if needed.
 */
const ensureSrvDnsResolvable = async (uri) => {
  if (!uri || !uri.startsWith('mongodb+srv://')) return;
  try {
    const match = uri.match(/^mongodb\+srv:\/\/(?:[^@/]+@)?([^/?]+)/i);
    if (!match) return;
    const srvHost = `_mongodb._tcp.${match[1]}`;
    await dns.promises.resolveSrv(srvHost);
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.code === 'ESERVFAIL' || err.code === 'ETIMEOUT') {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      if (!env.isTest) {
        console.warn(
          '[MasterDB] System DNS refused SRV lookup; switched Node DNS fallback to 8.8.8.8 / 1.1.1.1 for Atlas.'
        );
      }
    }
  }
};

/**
 * Connect to the TenantOS Master Database (tenantos_master).
 * Uses mongoose.createConnection() so the master pool stays completely
 * isolated from tenant-specific database connections.
 */
const connectMasterDB = async (overrideUri = null) => {
  if (masterConnection && masterConnection.readyState === 1) {
    return masterConnection;
  }

  if (connectingPromise) {
    return connectingPromise;
  }

  const uri = overrideUri || env.MONGO_URI;
  const dbName = env.MASTER_DB_NAME;

  connectingPromise = (async () => {
    try {
      await ensureSrvDnsResolvable(uri);

      const conn = mongoose.createConnection(uri, {
        dbName,
        maxPoolSize: env.MONGO_MAX_POOL_SIZE,
        minPoolSize: env.MONGO_MIN_POOL_SIZE,
        serverSelectionTimeoutMS: env.MONGO_SERVER_SELECTION_TIMEOUT_MS,
        autoIndex: !env.isProduction,
      });

      conn.on('error', (err) => {
        if (!env.isTest) {
          console.error(`[MasterDB] Connection error: ${err.message}`);
        }
      });

      conn.on('disconnected', () => {
        if (!env.isTest) {
          console.warn('[MasterDB] Disconnected from master database');
        }
      });

      await conn.asPromise();
      masterConnection = conn;

      if (!env.isTest) {
        console.log(`[MasterDB] Connected to database: ${conn.name}`);
      }
      return conn;
    } catch (err) {
      masterConnection = null;
      throw new Error(`Failed to connect to master database (${dbName}): ${err.message}`);
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
};

const getMasterConnection = () => {
  if (!masterConnection || masterConnection.readyState !== 1) {
    throw new Error('Master database is not connected. Call connectMasterDB() first.');
  }
  return masterConnection;
};

const setMasterUriOverride = (uri) => {
  env.MONGO_URI = uri;
};

const closeMasterDB = async () => {
  if (masterConnection) {
    await masterConnection.close();
    masterConnection = null;
    if (!env.isTest) {
      console.log('[MasterDB] Connection closed cleanly');
    }
  }
};

module.exports = {
  connectMasterDB,
  getMasterConnection,
  setMasterUriOverride,
  closeMasterDB,
};
