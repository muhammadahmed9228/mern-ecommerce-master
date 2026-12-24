import cron from "node-cron";
import { sendCartReminders } from "../modules/abandonedCarts/abandonedCart.service.js";

const EVERY_TEN_MINUTES = "*/10 * * * *";

// Started by server.js, never by app.js, so tests don't leave a timer running.
// `schedule` can be replaced in tests. Returns the task, which has stop().
export const startAbandonedCartJob = (schedule = cron.schedule) =>
    schedule(EVERY_TEN_MINUTES, async () => {
        try {
            const sent = await sendCartReminders();
            if (sent) console.log(`Sent ${sent} cart reminder(s)`);
        } catch (error) {
            console.error("Cart reminders failed:", error);
        }
    }, { noOverlap: true });
