export const entries = [];

export const record = (tankId, portions) => entries.push({ tankId, portions, at: new Date() });
