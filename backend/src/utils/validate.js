import mongoose from "mongoose";
import { ApiError } from "./ApiError.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isObjectIdString = (value) => typeof value === "string" && mongoose.isObjectIdOrHexString(value);

export const isEmail = (value) => typeof value === "string" && value.length <= 254 && EMAIL_PATTERN.test(value);

export const isHttpUrl = (value) => {
    try {
        return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
        return false;
    }
};

export const toSlug = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const requireText = (value, label, maxLength) => {
    if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
        throw new ApiError(400, `${label} is required and can be up to ${maxLength} characters`);
    }
    return value.trim();
};

export const optionalText = (value, label, maxLength) => {
    if (value === undefined || value === null || value === "") return "";
    return requireText(value, label, maxLength);
};

export const requireBoolean = (value, label) => {
    if (typeof value !== "boolean") throw new ApiError(400, `${label} must be true or false`);
    return value;
};
