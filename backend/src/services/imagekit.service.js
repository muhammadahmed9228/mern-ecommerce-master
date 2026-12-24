import { imagekit } from "../config/imagekit.js";
import { getImageFolder } from "../config/store.config.js";

// `file` comes from multer's memory storage
export const uploadImageKitFile = async (file, subfolder = "") => {
    const response = await imagekit.upload({
        file: file.buffer,
        fileName: file.originalname,
        folder: [getImageFolder(), subfolder].filter(Boolean).join("/")
    });
    return { url: `${response.url}?tr=w-1000,q-80`, fileId: response.fileId, name: response.name };
};

// ImageKit deletion is intentionally idempotent. A file that was already
// removed is treated as successfully cleaned up, which makes admin retries safe.
export const deleteImageKitFile = async (fileId) => {
    if (!fileId) return;

    try {
        await imagekit.deleteFile(fileId);
    } catch (error) {
        const statusCode = error?.statusCode || error?.status;
        const message = String(error?.message || "");
        if (statusCode === 404 || /not found|does not exist/i.test(message)) {
            return;
        }
        throw error;
    }
};
