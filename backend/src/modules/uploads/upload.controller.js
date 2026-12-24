import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { imagekit } from "../../config/imagekit.js";
import { uploadImageKitFile } from "../../services/imagekit.service.js";

export const uploadImage = asyncHandler(async (req, res) => {
    if (!req.file) {
        throw new ApiError(400, "No image file provided");
    }
    
    try {
        const image = await uploadImageKitFile(req.file);
        return res.status(200).json(new ApiResponse(200, image, "Image uploaded successfully"));
    } catch (error) {
        console.error("ImageKit Upload Error:", error);
        throw new ApiError(500, "Image upload failed");
    }
});

export const deleteImage = asyncHandler(async (req, res) => {
    const { fileId } = req.params;
    
    if (!fileId) {
        throw new ApiError(400, "File ID is required");
    }

    try {
        await imagekit.deleteFile(fileId);
        return res.status(200).json(new ApiResponse(200, {}, "Image deleted successfully"));
    } catch (error) {
        console.error("ImageKit Delete Error:", error);
        throw new ApiError(500, "Image deletion failed. Verify the file ID.");
    }
});