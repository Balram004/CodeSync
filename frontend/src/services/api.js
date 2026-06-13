import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

export async function createRoom(name) {
  const { data } = await client.post("/rooms/create", { name });
  return data;
}

export async function getRoom(roomId) {
  const { data } = await client.get(`/rooms/${roomId}`);
  return data;
}