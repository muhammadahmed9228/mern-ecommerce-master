import mongoose, { Schema } from "mongoose";

const categorySchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
        description: { type: String, default: "", trim: true, maxlength: 500 },
        imageUrl: { type: String, default: "" },
        // ImageKit id, needed to delete the file when the image is replaced
        imageFileId: { type: String, default: "" },
        parent: { type: Schema.Types.ObjectId, ref: "Category", default: null },
        isActive: { type: Boolean, default: true },
        sortOrder: { type: Number, default: 0 }
    },
    { timestamps: true }
);

categorySchema.index({ parent: 1, sortOrder: 1 });

export const Category = mongoose.model("Category", categorySchema);
