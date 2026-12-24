import mongoose, { Schema } from "mongoose";

// Addresses that asked for no more cart reminders. Kept until deleted by hand,
// so the choice outlives the cart it came from.
const reminderOptOutSchema = new Schema(
    { email: { type: String, required: true, unique: true, lowercase: true, trim: true } },
    { timestamps: { createdAt: true, updatedAt: false } }
);

export const ReminderOptOut = mongoose.model("ReminderOptOut", reminderOptOutSchema);
