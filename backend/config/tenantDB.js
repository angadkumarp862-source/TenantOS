const mongoose = require('mongoose');
const env = require('./env');
const { isValidTenantDatabaseName } = require('../utils/sanitize');
const { registerTenantModels } = require('../models/tenantModels');
const AppError = require('../utils/AppError');

// Cached Mongoose connections keyed by verified tenant databaseName
const tenantConnections = new Map();
// Deduplicate concurrent connection attempts for the same database
const pendingConnections = new Map();

/**
 * Establish or reuse a pooled Mongoose connection for a verified tenant database.
 * Security: NEVER accept arbitrary database names from frontend requests.
 * Only verified tenant.databaseName records matching /^tenant_[a-z0-9_]{2,48}$/ are allowed.
 */
const getTenantConnection = async (databaseName) => {
  if (!isValidTenantDatabaseName(databaseName)) {
    throw new AppError(
      'Invalid tenant database identifier.',
      400,
      'INVALID_TENANT_DB'
    );
  }

  // Return active cached connection immediately
  const cached = tenantConnections.get(databaseName);
  if (cached && cached.readyState === 1) {
    return cached;
  }

  // Drop stale/closed cached connection before reconnecting
  if (cached && cached.readyState !== 2) {
    tenantConnections.delete(databaseName);
  }

  // Reuse in-flight connection promise to prevent duplicate pools under concurrent load
  if (pendingConnections.has(databaseName)) {
    return pendingConnections.get(databaseName);
  }

  const connectionPromise = (async () => {
    let conn = null;
    try {
      conn = mongoose.createConnection(env.MONGO_URI, {
        dbName: databaseName,
        maxPoolSize: env.MONGO_MAX_POOL_SIZE,
        minPoolSize: env.MONGO_MIN_POOL_SIZE,
        serverSelectionTimeoutMS: env.MONGO_SERVER_SELECTION_TIMEOUT_MS,
        autoIndex: !env.isProduction,
      });

      conn.on('error', (err) => {
        if (!env.isTest) {
          console.error(`[TenantDB:${databaseName}] Error: ${err.message}`);
        }
      });

      conn.on('disconnected', () => {
        tenantConnections.delete(databaseName);
      });

      await conn.asPromise();

      // Pre-register tenant-scoped models cleanly (never duplicates on same connection)
      registerTenantModels(conn);

      tenantConnections.set(databaseName, conn);
      if (!env.isTest) {
        console.log(`[TenantDB] Connected & pooled database: ${databaseName}`);
      }
      return conn;
    } catch (err) {
      tenantConnections.delete(databaseName);
      if (conn) {
        try {
          await conn.close();
        } catch {
          // Ignore close failure after failed initial connect
        }
      }
      throw new AppError(
        `Unable to connect to tenant database (${databaseName}).`,
        503,
        'TENANT_DB_CONNECTION_ERROR',
        env.isProduction ? null : err.message
      );
    } finally {
      pendingConnections.delete(databaseName);
    }
  })();

  pendingConnections.set(databaseName, connectionPromise);
  return connectionPromise;
};

const getActiveTenantConnectionCount = () => tenantConnections.size;

const closeTenantConnection = async (databaseName) => {
  const conn = tenantConnections.get(databaseName);
  if (conn) {
    await conn.close();
    tenantConnections.delete(databaseName);
  }
};

const closeAllTenantConnections = async () => {
  const entries = Array.from(tenantConnections.entries());
  await Promise.all(
    entries.map(async ([dbName, conn]) => {
      try {
        await conn.close();
      } catch (err) {
        if (!env.isTest) {
          console.error(`[TenantDB:${dbName}] Error while closing: ${err.message}`);
        }
      } finally {
        tenantConnections.delete(dbName);
      }
    })
  );
};

module.exports = {
  getTenantConnection,
  getActiveTenantConnectionCount,
  closeTenantConnection,
  closeAllTenantConnections,
};
