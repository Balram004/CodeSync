import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true },
    name: { type: String, default: "Untitled Room" },
    language: { type: String, default: "javascript" },
    code: { type: String, default: "// Start coding here...\n" },
    messages: [
      {
        user: String,
        text: String,
        time: Date,
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model("Room", roomSchema);