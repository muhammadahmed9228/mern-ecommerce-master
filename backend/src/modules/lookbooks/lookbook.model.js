import mongoose, { Schema } from "mongoose";

export const MAX_HOTSPOTS = 20;

// Positions are percentages of the image, so pins stay in place at any size.
const hotspotSchema = new Schema({
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    xPercent: { type: Number, required: true, min: 0, max: 100 },
    yPercent: { type: Number, required: true, min: 0, max: 100 }
});

const lookbookSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 120 },
        imageUrl: { type: String, required: true, trim: true },
        // ImageKit id, needed to delete the file when the image is replaced
        imageFileId: { type: String, default: "" },
        isActive: { type: Boolean, default: true },
        sortOrder: { type: Number, default: 0 },
        hotspots: [hotspotSchema]
    },
    { timestamps: true }
);

lookbookSchema.index({ isActive: 1, sortOrder: 1 });

export const Lookbook = mongoose.model("Lookbook", lookbookSchema);
