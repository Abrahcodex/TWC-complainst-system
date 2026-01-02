"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getEmailQueue = getEmailQueue;
let queue = null;
function getEmailQueue() {
    if (queue)
        return queue;
    const { Queue } = require("bullmq");
    const { redis } = require("../lib/redis");
    queue = new Queue("email", { connection: redis });
    return queue;
}
