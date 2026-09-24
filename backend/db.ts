import mongoose from 'mongoose';

// Environment-driven config
const MAX_POOL_SIZE = process.env.NODE_ENV === 'production' ? 150 : 10;
const MIN_POOL_SIZE = process.env.NODE_ENV === 'production' ? 10 : 2;

/**
 * Production-Ready MongoDB Connection
 * Tuned for High-Concurrency Online Exam System (500-600 users)
 */
export async function connectDB() {
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.warn('MONGO_URI is not defined in the environment. Skipping MongoDB connection.');
    return;
  }

  try {
    await mongoose.connect(uri, {
      // Pool size tuning
      maxPoolSize: MAX_POOL_SIZE, // Limit max connections, connections are reused per request
      minPoolSize: MIN_POOL_SIZE, // Keep warm connections ready for cold-start latency
      maxConnecting: 10, // Limit simultaneous connection attempts

      // Timeouts tuned for burst traffic
      serverSelectionTimeoutMS: 5000, 
      socketTimeoutMS: 45000,
      connectTimeoutMS: 10000,
      waitQueueTimeoutMS: 10000, // Fail fast if wait queue is overloaded

      // Retry behavior
      retryWrites: true,
      retryReads: true,

      // Write/Read concern
      writeConcern: { w: 'majority', j: true }, // Durability is critical (no lost answers)
      readConcern: { level: 'majority' },
      
      // Indexing in production should be done manually
      autoIndex: process.env.NODE_ENV !== 'production',
    });

    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    // Custom exponential backoff could be implemented here for cold starts
    throw error;
  }
}

mongoose.connection.on('disconnected', () => {
  console.log('MongoDB disconnected');
});

mongoose.connection.on('error', (err) => {
  console.error('MongoDB connection error event:', err);
});

// Graceful shutdown handlers
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('MongoDB pool closed gracefully on SIGINT');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await mongoose.connection.close();
  console.log('MongoDB pool closed gracefully on SIGTERM');
  process.exit(0);
});
