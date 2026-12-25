import mongoose from "mongoose";

const connectDB = async () => {
    const connectionInstance = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`\nMongoDB connected !! DB HOST: ${connectionInstance.connection.host}`);
    return connectionInstance;
};

const NO_TRANSACTIONS = "This MongoDB server doesn't support transactions, so placing and cancelling orders will fail. " +
    "Use MongoDB Atlas or a one-node replica set: see \"MongoDB\" in README.md.";

// Transactions need a replica set or a sharded cluster (mongos)
export const checkTransactionSupport = async (connection = mongoose.connection) => {
    const hello = await connection.db.admin().command({ hello: 1 });
    if (hello.setName || hello.msg === "isdbgrid") return;
    if (process.env.NODE_ENV === "production") throw new Error(NO_TRANSACTIONS);
    console.warn(NO_TRANSACTIONS);
};

// These indexes stop double payments and messages, so a database that refuses
// to build them has to be noticed. The rest of the store can still run.
export const checkUniqueIndexes = async (modelNames, connection = mongoose.connection) => {
    const results = await Promise.allSettled(modelNames.map((name) => connection.model(name).init()));
    const failed = modelNames.filter((name, index) => results[index].status === "rejected");
    for (const name of failed) console.error(`The indexes of ${name} could not be built, so duplicates are possible. Fix this before taking online payments.`);
    return failed;
};

export default connectDB;
