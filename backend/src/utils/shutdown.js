// Returns a function that stops the scheduled jobs, lets running requests
// finish, and then closes the database. It gives up after `timeout`.
export const createShutdown = ({ server, jobs = [], disconnect, timeout = 10000, forceExit = () => process.exit(1) }) => {
    let stopping = null;

    const stop = async () => {
        const timer = setTimeout(() => {
            console.error("Shutdown took too long, stopping now.");
            forceExit();
        }, timeout);
        try {
            for (const job of jobs) await job.stop();
            await new Promise((resolve) => server.close(resolve)); // Also closes idle connections
            await disconnect();
        } finally {
            clearTimeout(timer);
        }
    };

    return () => (stopping ??= stop()); // A second signal doesn't start over
};
