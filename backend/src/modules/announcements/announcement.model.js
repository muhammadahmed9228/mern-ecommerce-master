import mongoose, { Schema } from "mongoose";
import { ANNOUNCEMENT_COLORS } from "../../config/store.config.js";

const announcementSchema = new Schema(
    {
        message: { type: String, required: true, trim: true, maxlength: 240 },
        link: { type: String, trim: true, default: "", maxlength: 2048 },
        activeStatus: { type: Boolean, default: true },
        backgroundColor: { type: String, default: ANNOUNCEMENT_COLORS.background, trim: true },
        textColor: { type: String, default: ANNOUNCEMENT_COLORS.text, trim: true }
    },
    { timestamps: true }
);

announcementSchema.index({ activeStatus: 1, updatedAt: -1 });

export const Announcement = mongoose.model("Announcement", announcementSchema);
