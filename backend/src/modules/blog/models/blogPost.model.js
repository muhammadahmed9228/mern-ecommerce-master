import mongoose, { Schema } from "mongoose";

export const POST_STATUSES = ["draft", "published"];

const blogPostSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 160 },
        slug: { type: String, required: true, unique: true },
        excerpt: { type: String, default: "", maxlength: 300 },
        contentHtml: { type: String, default: "" }, // Always cleaned by blog.service.js first
        coverImage: {
            url: { type: String, default: "" },
            fileId: { type: String, default: "" } // ImageKit id, needed to delete the file
        },
        tags: [{ type: String }],
        authorName: { type: String, default: "", maxlength: 80 },
        status: { type: String, enum: POST_STATUSES, default: "draft" },
        publishedAt: { type: Date, default: null }, // Kept when a post goes back to draft
        seoTitle: { type: String, default: "", maxlength: 160 },
        seoDescription: { type: String, default: "", maxlength: 300 }
    },
    { timestamps: true }
);

blogPostSchema.index({ status: 1, publishedAt: -1 });
blogPostSchema.index({ status: 1, tags: 1, publishedAt: -1 });
blogPostSchema.index({ updatedAt: -1 }); // Admin list

export const BlogPost = mongoose.model("BlogPost", blogPostSchema);
