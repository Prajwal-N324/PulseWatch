import dns from "node:dns";
import mongoose from "mongoose";

/**
 * Connects to MongoDB using the MONGODB_URI environment variable.
 * @returns {Promise<typeof mongoose>} The active Mongoose connection instance.
 */
export async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is missing from environment variables");
  }

  // On Windows, Node's c-ares resolver can fall back to 127.0.0.1 and refuse SRV queries.
  const dnsServers = dns.getServers();
  if (
    uri.startsWith("mongodb+srv:") &&
    dnsServers.length === 1 &&
    dnsServers[0] === "127.0.0.1"
  ) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }

  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
  });

  console.log(
    `[MongoDB] Connected: ${connection.connection.host}/${connection.connection.name}`
  );

  return connection;
}

export default connectDB;
