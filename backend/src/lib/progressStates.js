const { HttpError } = require("./errors");

const ALLOWED = {
  NOT_STARTED: ["IN_PROGRESS"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
};

function assertProgressTransition(from, to) {
  if (!(ALLOWED[from] || []).includes(to)) {
    throw new HttpError(409, `Progress cannot move from ${from} to ${to}`);
  }
}

module.exports = { assertProgressTransition };