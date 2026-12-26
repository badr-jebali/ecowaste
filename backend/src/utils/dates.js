/** Convert a `YYYY-MM-DD` string into a UTC-midnight Date (for @db.Date columns). */
const toDateOnly = (dateString) => new Date(`${dateString}T00:00:00.000Z`);

/** Format a Date (UTC-midnight @db.Date value) as `YYYY-MM-DD`. */
const formatDateOnly = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);

/** Today's date in UTC as `YYYY-MM-DD`. */
const todayDateOnly = () => new Date().toISOString().slice(0, 10);

/** ISO timestamp string (or null). */
const iso = (date) => (date ? new Date(date).toISOString() : null);

/** Add days to a `YYYY-MM-DD` string and return `YYYY-MM-DD`. */
const addDays = (dateString, days) => {
  const d = new Date(`${dateString}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const startOfDay = (dateString) => new Date(`${dateString}T00:00:00.000Z`);
const endOfDay = (dateString) => new Date(`${dateString}T23:59:59.999Z`);

module.exports = { toDateOnly, formatDateOnly, todayDateOnly, iso, addDays, startOfDay, endOfDay };
