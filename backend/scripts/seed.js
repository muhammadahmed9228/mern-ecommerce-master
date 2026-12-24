// Initializes a fresh client database: npm run seed
// Safe to re-run: existing admins and settings are never overwritten.
import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import connectDB from "../src/config/db.js";
import { FEATURES } from "../src/config/features.js";
import { getStoreDefaults } from "../src/config/store.config.js";
import { User } from "../src/modules/auth/user.model.js";
import { StoreSettings } from "../src/modules/settings/storeSettings.model.js";

const PLACEHOLDER_PASSWORD = "change_me_before_seeding";

const seedAdmin = async () => {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!email || !password) {
        throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env before seeding.");
    }
    if (password === PLACEHOLDER_PASSWORD) {
        throw new Error("ADMIN_PASSWORD is still the .env.example placeholder. Choose a real password.");
    }

    const existing = await User.findOne({ email });
    if (existing) {
        // Never promote an account someone else may have registered.
        if (existing.role !== "admin") {
            throw new Error(`${email} already exists as a customer. Use another ADMIN_EMAIL or change its role manually.`);
        }
        console.log(`Admin already exists, left unchanged: ${email}`);
        return;
    }

    await User.create({
        name: process.env.ADMIN_NAME?.trim() || "Store Admin",
        email,
        password,
        role: "admin",
        isEmailVerified: true
    });
    console.log(`Admin created: ${email}`);
};

const seedSettings = async () => {
    if (await StoreSettings.exists({ key: "default" })) {
        console.log("StoreSettings already exist, left unchanged.");
        return;
    }

    const { storeName, supportEmail } = getStoreDefaults();
    await StoreSettings.create({
        storeName,
        ...(supportEmail ? { supportEmail } : {}),
        features: Object.fromEntries(Object.entries(FEATURES).map(([name, feature]) => [name, feature.default]))
    });
    console.log(`StoreSettings created for "${storeName}".`);
};

export const seed = async () => {
    await Promise.all([User.init(), StoreSettings.init()]);
    await seedAdmin();
    await seedSettings();
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await connectDB();
        await seed();
        console.log("Seed complete.");
    } catch (error) {
        console.error("Seed failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
