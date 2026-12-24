import mongoose, { Schema } from "mongoose";

// One signed-in browser. Its refresh token carries the session's id and
// generation, and only the newest generation is valid.
const sessionSchema = new Schema({
    _id: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // The user's tokenVersion at sign-in. Ending all sessions raises it.
    tokenVersion: { type: Number, required: true },
    generation: { type: Number, default: 0 },
    rotatedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true }
});

sessionSchema.index({ user: 1, rotatedAt: -1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model("Session", sessionSchema);
