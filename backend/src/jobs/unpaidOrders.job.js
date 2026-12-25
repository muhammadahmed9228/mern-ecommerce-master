import cron from "node-cron";
import { announceMissedPayments, cancelUnpaidOrders, followUpPayments } from "../modules/payments/services/payment.service.js";

const EVERY_FIVE_MINUTES = "*/5 * * * *";

// Each step runs even if the one before it failed
const runStep = async (name, step) => {
    try {
        return await step();
    } catch (error) {
        console.error(`${name} failed:`, error);
        return 0;
    }
};

// Started by server.js, like the cart reminders. Safe on several servers at once.
export const startUnpaidOrdersJob = (schedule = cron.schedule) =>
    schedule(EVERY_FIVE_MINUTES, async () => {
        await runStep("Following up on online payments", followUpPayments);
        const cancelled = await runStep("Checking unpaid online orders", cancelUnpaidOrders);
        if (cancelled) console.log(`Cancelled ${cancelled} unpaid online order(s)`);
        await runStep("Announcing paid orders", announceMissedPayments);
    }, { noOverlap: true });
