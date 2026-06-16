import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true },
    name: { type: String, default: "Untitled Room" },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    passwordHash: String,
    passwordSalt: String,
    isReadOnly: { type: Boolean, default: false },
    files: [
      {
        fileId: { type: String, required: true },
        name: { type: String, required: true },
        language: { type: String, default: "javascript" },
        content: { type: String, default: "" },
      },
    ],
    activeFileId: String,
    // Retained so rooms created before multi-file support still load.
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
