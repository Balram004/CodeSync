const requiredInProduction = ["MONGO_URI", "AUTH_SECRET", "FRONTEND_URL"];

function splitCsv(value) {
  return value
    ? value.split(",").map((item) => item.trim()).filter(Boolean)
    : [];
}

export function validateEnv() {
  const missing = requiredInProduction.filter((key) => !process.env[key]);
  if (process.env.NODE_ENV === "production" && missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required");
  }

  if (!process.env.AUTH_SECRET) {
    console.warn("AUTH_SECRET is not set. Using the local development secret.");
  }
}

export function getCorsOrigins() {
  const origins = splitCsv(process.env.CORS_ORIGINS);
  if (process.env.FRONTEND_URL) origins.push(process.env.FRONTEND_URL);
  if (!origins.length) origins.push("http://localhost:5173");
  return [...new Set(origins)];
}

export function getIceServers() {
  const servers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const turnUrls = splitCsv(process.env.TURN_URLS);
  if (turnUrls.length) {
    servers.push({
      urls: turnUrls,
      username: process.env.TURN_USERNAME || "",
      credential: process.env.TURN_CREDENTIAL || "",
    });
  }
  return servers;
}
