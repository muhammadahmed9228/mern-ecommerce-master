import mongoose from "mongoose";
import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

const fromDuplicateKey = ({ keyPattern }) => {
    const field = Object.keys(keyPattern || {}).at(-1)?.split(".").at(-1);
    return new ApiError(409, field ? `This ${field} is already in use` : "This record already exists");
};

// Errors the client can act on keep a useful message. Anything else becomes a
// plain 500, so database and library details never leave the server.
const toApiError = (error) => {
    if (error instanceof ApiError) return error;
    if (error instanceof mongoose.Error.ValidationError) {
        const messages = Object.values(error.errors).map(({ name, path, message }) =>
            (name === "CastError" ? `Invalid ${path}` : message));
        return new ApiError(400, messages.join(". ") || "Invalid data", messages);
    }
    if (error instanceof mongoose.Error.CastError) {
        return new ApiError(400, `Invalid ${error.path === "_id" ? "id" : error.path}`);
    }
    if (error instanceof multer.MulterError) return new ApiError(400, error.message);
    if (error?.code === 11000) return fromDuplicateKey(error);
    // Set by Express and its body parsers, e.g. for malformed JSON
    const status = error?.statusCode;
    if (status >= 400 && status < 500) return new ApiError(status, error.message);
    return new ApiError(500, "Something went wrong. Please try again later.");
};

const errorHandler = (err, req, res, next) => {
    const error = toApiError(err);
    if (error.statusCode >= 500) console.error(`${req.method} ${req.baseUrl}${req.path} failed:`, err);

    return res.status(error.statusCode).json({
        ...error,
        message: error.message,
        ...(process.env.NODE_ENV === "development" ? { stack: err?.stack } : {})
    });
};

export { errorHandler };
