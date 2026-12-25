import "dotenv/config";
import mongoose from "mongoose";
import connectDB, { checkTransactionSupport, checkUniqueIndexes } from "./src/config/db.js";
import { checkConfig } from "./src/config/startupCheck.js";
import { createShutdown } from "./src/utils/shutdown.js";

const PORT = process.env.PORT || 4000;

const startServer = async () => {
    try {
        checkConfig();
        await connectDB();
        await checkTransactionSupport();

        // Loaded after the check, because some modules read their keys on import
        const { app } = await import("./src/app.js");
        const { fillFinalPrices } = await import("./src/modules/products/product.model.js");
        await fillFinalPrices();
        await checkUniqueIndexes(["PaymentTransaction", "PaymentEvent", "WhatsAppMessage"]);
        const { startAbandonedCartJob } = await import("./src/jobs/abandonedCart.job.js");
        const { startUnpaidOrdersJob } = await import("./src/jobs/unpaidOrders.job.js");

        const server = app.listen(PORT, (error) => {
            if (error) {
                console.error(`Server could not listen on port ${PORT}:`, error.message);
                process.exit(1);
            }
            console.log(`Server is running at port : ${PORT}`);
        });

        const shutdown = createShutdown({
            server,
            jobs: [startAbandonedCartJob(), startUnpaidOrdersJob()],
            disconnect: () => mongoose.disconnect()
        });
        // Hosts send SIGTERM before a deploy or restart; SIGINT is Ctrl+C
        for (const signal of ["SIGTERM", "SIGINT"]) {
            process.on(signal, () => {
                shutdown().catch((error) => {
                    console.error("Shutdown failed:", error);
                    process.exit(1);
                });
            });
        }
    } catch (error) {
        console.error("Server startup aborted:", error.message);
        process.exitCode = 1;
        await mongoose.disconnect();
    }
};

startServer();
