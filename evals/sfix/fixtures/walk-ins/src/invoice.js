export const total = (job) => job.parts.reduce((sum, part) => sum + part.price, 0);
