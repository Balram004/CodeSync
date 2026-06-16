import axios from "axios";

const SESSION_KEY = "codesync-session";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

client.interceptors.request.use((config) => {
  const token = getSession()?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export async function registerUser(payload) {
  const { data } = await client.post("/auth/register", payload);
  saveSession(data);
  return data;
}

export async function loginUser(payload) {
  const { data } = await client.post("/auth/login", payload);
  saveSession(data);
  return data;
}

export async function createRoom(payload) {
  const { data } = await client.post("/rooms/create", payload);
  return data;
}

export async function joinRoom(roomId, password = "") {
  const { data } = await client.post(`/rooms/${roomId}/join`, { password });
  return data;
}

export async function getRoom(roomId) {
  const { data } = await client.get(`/rooms/${roomId}`);
  return data;
}

export async function getRecentRooms() {
  const { data } = await client.get("/rooms/recent");
  return data;
}

export async function updateRoomSettings(roomId, payload) {
  const { data } = await client.patch(`/rooms/${roomId}/settings`, payload);
  return data;
}

export async function kickRoomUser(roomId, userId) {
  const { data } = await client.post(`/rooms/${roomId}/kick`, { userId });
  return data;
}

export async function deleteRoom(roomId) {
  const { data } = await client.delete(`/rooms/${roomId}`);
  return data;
}

export async function getAppConfig() {
  const { data } = await client.get("/config");
  return data;
}

export async function runCode(payload) {
  const { data } = await client.post("/execution/run", payload);
  return data;
}

export async function reviewCode(payload) {
  const { data } = await client.post("/execution/review", payload);
  return data;
}

export async function completeCode(payload) {
  const { data } = await client.post("/execution/complete", payload);
  return data;
}

export function getApiError(error, fallback) {
  return error.response?.data?.error || fallback;
}
